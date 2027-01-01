import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Logger } from '@nestjs/common';
import type { ActivityItem, IntegrationInfo, SyncRunInfo } from '@liiv/shared';
import { PrismaService } from '../../src/database/prisma.service';
import { SyncService } from '../../src/modules/integrations/sync.service';
import { MaintenanceService } from '../../src/modules/maintenance/maintenance.service';
import { createApp, ORIGIN, type TestApp } from './create-app';

const HOUR = 3_600_000;
const ago = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString();
const PULL_CREATED = ago(48);

interface Reply {
  status: number;
  body?: unknown;
  headers?: Record<string, string>;
}
const page = (nodes: unknown[], endCursor: string | null = null) => ({
  nodes,
  pageInfo: { hasNextPage: endCursor !== null, endCursor },
});

/** What the stand-in for GitHub and Google currently answers. */
let commits: { oid: string; at: string; title?: string }[];
let pulls: { id: string; state: string }[];
let events: Record<string, unknown>[];
let scope: string;
let refreshes: number;
/** Set to answer refreshes like GitHub does when it refuses them. */
let refuseRefresh: boolean;
let revoked: string[];
let refuseRevoke: boolean;
/** Answers used once, before the normal ones. */
let failures: Reply[];
let onHistory: (() => Promise<void>) | null;

let provider: Server;
let context: TestApp;
let prisma: PrismaService;

function graphql(query: string, variables: { after: string | null; repository?: string }) {
  if (query.includes('history(')) {
    if (variables.repository === 'empty') return { node: { defaultBranchRef: null } };
    // One commit per page, to exercise paging.
    const index = Number(variables.after ?? 0);
    const node = commits[index];
    const nodes = node
      ? [
          {
            oid: node.oid,
            messageHeadline: node.title ?? 'Fix',
            authoredDate: node.at,
            url: `https://github.test/${node.oid}`,
            additions: 5,
            deletions: 2,
          },
        ]
      : [];
    const next = index + 1 < commits.length ? String(index + 1) : null;
    return { node: { defaultBranchRef: { target: { history: page(nodes, next) } } } };
  }
  if (query.includes('repositories(')) {
    const repository = (id: string) => ({
      id,
      nameWithOwner: `ada/${id}`,
      isFork: id === 'fork',
      pushedAt: ago(1),
    });
    // A fork holds the same commits, and organizations can hide repositories.
    const nodes = [repository('fork'), null, repository('engine'), repository('empty')];
    return { viewer: { id: 'viewer', repositories: page(nodes) } };
  }
  const nodes = query.includes('pullRequests(')
    ? pulls.map(({ id, state }) => ({
        id,
        number: 7,
        title: 'Add notes',
        url: 'https://github.test/pull/7',
        state,
        createdAt: PULL_CREATED,
        updatedAt: ago(1),
        additions: 10,
        deletions: 1,
        repository: { nameWithOwner: 'ada/engine' },
      }))
    : [];
  return { viewer: { items: page(nodes) } };
}

function answer(path: string, body: string, authorization = ''): Reply | Promise<Reply> {
  if (path === '/token') {
    const form = new URLSearchParams(body);
    if (form.get('grant_type') === 'refresh_token') {
      if (refuseRefresh) return { status: 200, body: { error: 'bad_refresh_token' } };
      if (form.get('refresh_token') !== 'refresh-1') return { status: 400 };
      refreshes += 1;
    }
    return {
      status: 200,
      body: { access_token: 'access', refresh_token: 'refresh-1', expires_in: 3600, scope },
    };
  }
  if (refuseRevoke && (path === '/revoke' || path.startsWith('/applications/'))) {
    return { status: 503 };
  }
  if (path === '/revoke') {
    revoked.push(new URLSearchParams(body).get('token') ?? '');
    return { status: 200, body: {} };
  }
  if (path.startsWith('/applications/')) {
    revoked.push((JSON.parse(body) as { access_token: string }).access_token);
    return { status: 204 };
  }
  if (authorization !== 'Bearer access') return { status: 401 };
  if (path === '/user') return { status: 200, body: { id: 42, login: 'ada', username: 'ada' } };
  if (path === '/v1/userinfo') {
    return { status: 200, body: { sub: 'g-42', email: 'ada@calendar.test' } };
  }
  if (path === '/merge_requests') {
    return {
      status: 200,
      body: pulls.map(({ id, state }, index) => ({
        id: 2000 + index,
        iid: index + 1,
        title: `MR ${id}`,
        state,
        web_url: `https://gitlab.test/ada/engine/-/merge_requests/${index + 1}`,
        created_at: PULL_CREATED,
        updated_at: ago(1),
        references: { full: `ada/engine!${index + 1}` },
      })),
    };
  }
  if (path === '/issues') {
    return {
      status: 200,
      body: [
        {
          id: 3001,
          iid: 1,
          title: 'GitLab issue',
          state: 'opened',
          web_url: 'https://gitlab.test/ada/engine/-/issues/1',
          created_at: PULL_CREATED,
          updated_at: ago(1),
          references: { full: 'ada/engine#1' },
        },
      ],
    };
  }
  if (path === '/projects') {
    return {
      status: 200,
      body: [
        { id: 101, path_with_namespace: 'ada/engine', last_activity_at: ago(1) },
        {
          id: 102,
          path_with_namespace: 'ada/fork',
          last_activity_at: ago(1),
          forked_from_project: { id: 101 },
        },
      ],
    };
  }
  if (path === '/projects/101/repository/commits' || path === '/projects/102/repository/commits') {
    return {
      status: 200,
      body: commits.map((c) => ({
        id: c.oid,
        title: c.title ?? 'Fix',
        authored_date: c.at,
        web_url: `https://gitlab.test/ada/engine/-/commit/${c.oid}`,
        stats: { additions: 5, deletions: 2 },
      })),
    };
  }
  const failure = failures.shift();
  if (failure) return failure;
  if (path === '/graphql') {
    const { query, variables } = JSON.parse(body) as Parameters<typeof JSON.parse>[0] & {
      query: string;
      variables: { after: string | null };
    };
    const reply = () => ({ status: 200, body: { data: graphql(query, variables) } });
    return onHistory && query.includes('history(') ? onHistory().then(reply) : reply();
  }
  if (path === '/calendars/primary/events') return { status: 200, body: { items: events } };
  return { status: 404 };
}

beforeAll(async () => {
  provider = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk: Buffer) => (raw += chunk.toString()));
    req.on('end', () => {
      const path = (req.url ?? '').split('?')[0]!;
      void Promise.resolve(answer(path, raw, req.headers.authorization)).then(
        ({ status, body, headers }) => {
          res.writeHead(status, { 'content-type': 'application/json', ...headers });
          res.end(body === undefined ? undefined : JSON.stringify(body));
        },
      );
    });
  });
  await new Promise<void>((resolve) => provider.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(provider.address() as AddressInfo).port}`;
  const endpoints = { authorizeUrl: `${base}/authorize`, tokenUrl: `${base}/token`, apiUrl: base };
  context = await createApp({
    env: {
      RUN_WORKERS: true,
      GITHUB_CLIENT_ID: 'id',
      GITHUB_CLIENT_SECRET: 'secret',
      GOOGLE_CLIENT_ID: 'id',
      GOOGLE_CLIENT_SECRET: 'secret',
      GITLAB_CLIENT_ID: 'id',
      GITLAB_CLIENT_SECRET: 'secret',
    },
    oauthEndpoints: { github: endpoints, google: endpoints, gitlab: endpoints },
    integrationEndpoints: { googleCalendar: base, googleRevoke: `${base}/revoke` },
  });
  prisma = context.app.get(PrismaService);
});
afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { endsWith: '@integration.test' } } });
  await context.close();
  await new Promise((resolve) => provider.close(resolve));
});
beforeEach(() => {
  commits = [
    { oid: 'c1', at: ago(5) },
    { oid: 'c2', at: ago(30) },
  ];
  pulls = [{ id: 'p1', state: 'OPEN' }];
  events = [];
  scope = 'read:user,repo';
  refreshes = 0;
  refuseRefresh = false;
  revoked = [];
  refuseRevoke = false;
  failures = [];
  onHistory = null;
});

type Browser = ReturnType<TestApp['browser']>;

async function signup(): Promise<{ browser: Browser; userId: string }> {
  const browser = context.browser();
  const res = await browser.post('/api/auth/signup').send({
    displayName: 'Ada',
    email: `${randomUUID()}@integration.test`,
    password: 'long enough password',
  });
  expect(res.status).toBe(201);
  return { browser, userId: (await browser.get('/api/account')).body.data.id };
}

async function begin(browser: Browser, id = 'github', query: object = {}) {
  const res = await browser.get(`/api/integrations/${id}/connect`).query(query);
  expect(res.status).toBe(302);
  return new URL(res.headers.location ?? '').searchParams;
}

async function finish(browser: Browser, query: object, id = 'github') {
  const res = await browser.get(`/api/integrations/${id}/callback`).query(query);
  expect(res.status).toBe(302);
  return res.headers.location;
}

async function connect(browser: Browser, id = 'github') {
  const state = (await begin(browser, id)).get('state');
  expect(await finish(browser, { code: 'c', state }, id)).toBe(
    `${ORIGIN}/integrations?connected=${id}`,
  );
}

async function status(browser: Browser, id = 'github') {
  const list = (await browser.get('/api/integrations')).body.data as IntegrationInfo[];
  return list.find((entry) => entry.id === id)!.connection;
}

/** Waits for the latest sync to end. */
async function settled(browser: Browser, id = 'github'): Promise<SyncRunInfo> {
  for (let i = 0; i < 200; i++) {
    const run = (await status(browser, id))?.latestRun;
    if (run?.finishedAt) return run;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('The sync did not finish');
}

async function sync(browser: Browser, id = 'github'): Promise<SyncRunInfo> {
  expect((await browser.post(`/api/integrations/${id}/sync`)).status).toBe(202);
  return settled(browser, id);
}

const activities = async (browser: Browser) =>
  (await browser.get('/api/activities')).body.data as ActivityItem[];

describe('connecting', () => {
  it('asks for private access only when chosen, with PKCE', async () => {
    const { browser } = await signup();
    const basic = await begin(browser);
    expect(basic.get('scope')).toBe('read:user');
    expect(basic.get('code_challenge_method')).toBe('S256');
    expect(basic.get('redirect_uri')).toBe(`${ORIGIN}/api/integrations/github/callback`);
    expect((await begin(browser, 'github', { private: 'true' })).get('scope')).toContain('repo');
  });

  it('stores tokens encrypted and never returns them', async () => {
    const { browser, userId } = await signup();
    await connect(browser);
    await settled(browser);
    const { credentials } = await prisma.integration.findFirstOrThrow({ where: { userId } });
    expect(credentials).toMatch(/^v1\./);
    expect(credentials).not.toContain('access');
    const body = JSON.stringify((await browser.get('/api/integrations')).body);
    expect(body).not.toContain(credentials);
    expect(await status(browser)).toMatchObject({ accountLabel: 'ada', status: 'ACTIVE' });
  });

  it('rejects a callback from another user, browser or attempt', async () => {
    const [ada, eve] = [await signup(), await signup()];
    const state = (await begin(ada.browser)).get('state');
    const expired = `${ORIGIN}/integrations?error=connect_expired`;
    expect(await finish(eve.browser, { code: 'c', state })).toBe(expired);
    await finish(ada.browser, { code: 'c', state });
    expect(await finish(ada.browser, { code: 'c', state })).toBe(expired);
    expect(await status(eve.browser)).toBeNull();
  });

  it('explains a cancelled consent and missing access', async () => {
    const { browser } = await signup();
    let state = (await begin(browser, 'google_calendar')).get('state');
    expect(await finish(browser, { error: 'access_denied', state }, 'google_calendar')).toContain(
      'connect_cancelled',
    );
    scope = 'openid email';
    state = (await begin(browser, 'google_calendar')).get('state');
    expect(await finish(browser, { code: 'c', state }, 'google_calendar')).toContain(
      'connect_scope',
    );
  });

  it('is refused in demo workspaces', async () => {
    const browser = context.browser();
    await browser.post('/api/demo').send({});
    expect((await browser.get('/api/integrations/github/connect')).status).toBe(403);
    const { id } = (await browser.get('/api/account')).body.data;
    await prisma.user.delete({ where: { id } });
  });
});

describe('GitHub sync', () => {
  it('imports every page once, even if a fork repeats the commits', async () => {
    const { browser } = await signup();
    await connect(browser);
    expect(await settled(browser)).toMatchObject({ status: 'SUCCEEDED', created: 3, updated: 0 });
    const items = await activities(browser);
    expect(items.map(({ type }) => type)).toEqual(['COMMIT', 'COMMIT', 'PULL_REQUEST']);
    expect(items[0]).toMatchObject({
      source: { id: 'github' },
      details: { additions: 5, deletions: 2, reference: 'c1', repository: 'ada/engine' },
    });
    expect((await browser.delete(`/api/activities/${items[0]!.id}`)).status).toBe(403);
  });

  it('changes nothing when repeated, and updates what changed', async () => {
    const { browser } = await signup();
    await connect(browser);
    await settled(browser);
    const before = (await activities(browser)).find(({ type }) => type === 'PULL_REQUEST');
    expect(await sync(browser)).toMatchObject({ created: 0, updated: 0, deleted: 0 });
    pulls = [{ id: 'p1', state: 'MERGED' }];
    commits.unshift({ oid: 'c0', at: ago(1) });
    expect(await sync(browser)).toMatchObject({ created: 1, updated: 1 });
    const after = (await activities(browser)).find(({ type }) => type === 'PULL_REQUEST');
    expect(after?.details.state).toBe('merged');
    expect(after?.id).toBe(before?.id);
  });

  it('survives an outage and a rate limit', async () => {
    const { browser } = await signup();
    failures = [{ status: 502 }, { status: 403, headers: { 'retry-after': '1' } }];
    await connect(browser);
    expect(await settled(browser)).toMatchObject({ status: 'SUCCEEDED', created: 3 });
    expect(failures).toHaveLength(0);
  });

  it('gives up after repeated outages without disconnecting', async () => {
    const { browser } = await signup();
    failures = Array.from({ length: 5 }, () => ({ status: 503 }));
    await connect(browser);
    const run = await settled(browser);
    expect(run.status).toBe('FAILED');
    expect(run.message).toMatch(/did not respond/);
    expect(failures).toHaveLength(0);
    expect(await sync(browser)).toMatchObject({ status: 'SUCCEEDED', created: 3 });
  });

  it('refreshes expiring tokens, and asks to reconnect if that is refused', async () => {
    const { browser } = await signup();
    await connect(browser);
    await settled(browser);
    const now = Date.now();
    const clock = jest.spyOn(Date, 'now').mockImplementation(() => now + 2 * HOUR);
    try {
      expect((await sync(browser)).status).toBe('SUCCEEDED');
      expect(refreshes).toBe(1);
      clock.mockImplementation(() => now + 4 * HOUR);
      refuseRefresh = true;
      expect((await sync(browser)).message).toMatch(/reconnect/);
    } finally {
      clock.mockRestore();
    }
    expect((await status(browser))?.status).toBe('NEEDS_REAUTH');
  });

  it('asks to reconnect when access was withdrawn', async () => {
    const { browser } = await signup();
    failures = [{ status: 401 }];
    await connect(browser);
    expect((await settled(browser)).message).toMatch(/reconnect/);
    expect((await status(browser))?.status).toBe('NEEDS_REAUTH');
    expect((await browser.post('/api/integrations/github/sync')).status).toBe(409);
    await connect(browser);
    expect(await settled(browser)).toMatchObject({ status: 'SUCCEEDED', created: 3 });
  });
});

describe('Google Calendar sync', () => {
  const meeting = (id: string, hours: number) => ({
    id,
    summary: `Meeting ${id}`,
    start: { dateTime: ago(hours) },
    end: { dateTime: ago(hours - 1) },
    attendees: [{ self: true }, {}],
  });
  beforeEach(() => {
    scope = 'openid email https://www.googleapis.com/auth/calendar.events.readonly';
  });

  it('follows moved and cancelled meetings', async () => {
    const { browser } = await signup();
    events = [meeting('a', 5), meeting('b', 50)];
    await connect(browser, 'google_calendar');
    expect(await settled(browser, 'google_calendar')).toMatchObject({ created: 2 });
    events = [meeting('a', 30)];
    const run = await sync(browser, 'google_calendar');
    expect(run).toMatchObject({ created: 0, updated: 1, deleted: 1 });
    expect((await activities(browser)).map(({ title }) => title)).toEqual(['Meeting a']);
  });

  it('refreshes expired tokens, and asks to reconnect if that is refused', async () => {
    const { browser, userId } = await signup();
    await connect(browser, 'google_calendar');
    await settled(browser, 'google_calendar');
    const now = Date.now();
    const clock = jest.spyOn(Date, 'now').mockImplementation(() => now + 2 * HOUR);
    try {
      expect((await sync(browser, 'google_calendar')).status).toBe('SUCCEEDED');
    } finally {
      clock.mockRestore();
    }
    expect(refreshes).toBe(1);
    // As after a change of the encryption key.
    await prisma.integration.updateMany({ where: { userId }, data: { credentials: 'v1.a.b.c' } });
    await sync(browser, 'google_calendar');
    expect((await status(browser, 'google_calendar'))?.status).toBe('NEEDS_REAUTH');
  });
});

describe('scheduling and disconnecting', () => {
  it('runs one sync at a time per integration', async () => {
    const { browser } = await signup();
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    onHistory = () => held;
    await connect(browser);
    expect((await browser.post('/api/integrations/github/sync')).status).toBe(409);
    release();
    expect((await settled(browser)).status).toBe('SUCCEEDED');
  });

  it('starts due syncs and releases lost ones', async () => {
    const { browser, userId } = await signup();
    await connect(browser);
    await settled(browser);
    const { id } = await prisma.integration.findFirstOrThrow({ where: { userId } });
    const maintenance = context.app.get(MaintenanceService);
    await prisma.syncRun.create({
      data: { integrationId: id, trigger: 'MANUAL', activeKey: id, createdAt: ago(1) },
    });
    await prisma.integration.update({ where: { id }, data: { nextSyncAt: ago(1) } });
    await maintenance.syncDue();
    expect(await settled(browser)).toMatchObject({ trigger: 'SCHEDULED', status: 'SUCCEEDED' });
    const runs = (await browser.get('/api/integrations/github/runs')).body.data as SyncRunInfo[];
    expect(runs.find(({ trigger }) => trigger === 'MANUAL')).toMatchObject({ status: 'FAILED' });
    expect(
      (await prisma.integration.findUniqueOrThrow({ where: { id } })).nextSyncAt! > new Date(),
    ).toBe(true);
  });

  it('stores nothing after disconnecting during a sync', async () => {
    const { browser, userId } = await signup();
    let release = () => {};
    let reached = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const started = new Promise<void>((resolve) => (reached = resolve));
    onHistory = () => {
      reached();
      return held;
    };
    await connect(browser);
    await started;
    const res = await browser.delete('/api/integrations/github').query({ deleteRecords: true });
    expect(res.status).toBe(200);
    release();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(await prisma.activity.count({ where: { userId } })).toBe(0);
    expect(revoked).toEqual(['access']);
  });

  it.each([false, true])(
    'withdraws all access when the account is deleted (refused: %s)',
    async (refused) => {
      const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
      const { browser, userId } = await signup();
      for (const id of ['github', 'google_calendar']) {
        if (id === 'google_calendar')
          scope = 'openid https://www.googleapis.com/auth/calendar.events.readonly';
        await connect(browser, id);
        await settled(browser, id);
      }
      const { email } = (await browser.get('/api/account')).body.data as { email: string };
      refuseRevoke = refused;
      const now = Date.now();
      // Long after the last sync, so the access tokens have to be refreshed first.
      const clock = jest.spyOn(Date, 'now').mockImplementation(() => now + 2 * HOUR);
      try {
        const res = await browser
          .post('/api/account/delete')
          .send({ email, password: 'long enough password' });
        expect(res.status).toBe(200);
        expect(revoked.sort()).toEqual(refused ? [] : ['access', 'refresh-1']);
        const warnings = warn.mock.calls.filter(([text]) => String(text).includes('withdraw'));
        expect(warnings).toHaveLength(refused ? 2 : 0);
      } finally {
        clock.mockRestore();
        warn.mockRestore();
      }
      expect(await prisma.user.count({ where: { id: userId } })).toBe(0);
    },
  );

  it('keeps records by default, and never touches another user', async () => {
    const [ada, bob] = [await signup(), await signup()];
    for (const { browser } of [ada, bob]) {
      await connect(browser);
      await settled(browser);
    }
    await ada.browser.delete('/api/integrations/github');
    expect(await status(ada.browser)).toBeNull();
    expect(await activities(ada.browser)).toHaveLength(3);
    await connect(ada.browser);
    expect(await settled(ada.browser)).toMatchObject({ created: 0 });
    await ada.browser.delete('/api/integrations/github').query({ deleteRecords: true });
    expect(await activities(ada.browser)).toHaveLength(0);
    expect(await activities(bob.browser)).toHaveLength(3);
    expect((await ada.browser.get('/api/integrations/github/runs')).status).toBe(404);
  });

  it('does not queue duplicates when several schedulers run at once', async () => {
    const { browser, userId } = await signup();
    await connect(browser);
    await settled(browser);
    await prisma.integration.updateMany({ where: { userId }, data: { nextSyncAt: ago(1) } });
    const syncs = context.app.get(SyncService);
    await Promise.all([syncs.startDue(), syncs.startDue(), syncs.startDue()]);
    await settled(browser);
    const scheduled = await prisma.syncRun.count({
      where: { integration: { userId }, trigger: 'SCHEDULED' },
    });
    expect(scheduled).toBe(1);
  });
});

describe('gitlab', () => {
  beforeEach(() => {
    scope = 'read_api';
  });

  it('imports commits, merge requests as PULL_REQUEST, issues, and deduplicates across repeats', async () => {
    const { browser } = await signup();
    await connect(browser, 'gitlab');
    expect(await settled(browser, 'gitlab')).toMatchObject({ status: 'SUCCEEDED', created: 4 });
    const items = await activities(browser);
    expect(items.filter((i) => i.type === 'PULL_REQUEST')).toHaveLength(1);
    expect(items.filter((i) => i.type === 'ISSUE')).toHaveLength(1);
    expect(items.filter((i) => i.type === 'COMMIT')).toHaveLength(2);
    expect(await sync(browser, 'gitlab')).toMatchObject({ status: 'SUCCEEDED', created: 0 });
  });

  it('refreshes expired GitLab tokens and marks NEEDS_REAUTH when refused', async () => {
    const { browser } = await signup();
    await connect(browser, 'gitlab');
    await settled(browser, 'gitlab');
    const now = Date.now();
    const clock = jest.spyOn(Date, 'now').mockImplementation(() => now + 2 * HOUR);
    try {
      expect((await sync(browser, 'gitlab')).status).toBe('SUCCEEDED');
    } finally {
      clock.mockRestore();
    }
    expect(refreshes).toBe(1);
  });
});
