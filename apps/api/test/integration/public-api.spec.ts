import { randomUUID } from 'node:crypto';
import {
  type ActivityItem,
  API_RATE_LIMIT,
  API_SCOPES,
  type ApiKeyInfo,
  type ApiScope,
  type ApiUsage,
  type BookProgress,
  type CategoryAnalytics,
  type NewApiKey,
  type Period,
  PUBLIC_ENDPOINTS,
} from '@liiv/shared';
import request from 'supertest';
import { PrismaService } from '../../src/database/prisma.service';
import { MaintenanceService } from '../../src/modules/maintenance/maintenance.service';
import { createApp, type TestApp } from './create-app';

let context: TestApp;
let prisma: PrismaService;

beforeAll(async () => {
  context = await createApp();
  prisma = context.app.get(PrismaService);
});
afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { endsWith: '@public-api.test' } } });
  await context.close();
});

type Browser = ReturnType<TestApp['browser']>;

async function signup(timezone = 'UTC'): Promise<Browser> {
  const browser = context.browser();
  const res = await browser.post('/api/auth/signup').send({
    displayName: 'Ada',
    email: `${randomUUID()}@public-api.test`,
    password: 'long enough password',
    timezone,
  });
  expect(res.status).toBe(201);
  return browser;
}

async function createKey(
  browser: Browser,
  scopes: readonly ApiScope[] = API_SCOPES,
): Promise<NewApiKey> {
  const res = await browser
    .post('/api/developer/keys')
    .send({ name: 'Script', scopes, expiresInDays: 30 });
  expect(res.status).toBe(201);
  return res.body.data as NewApiKey;
}

/** A program with a key, without cookies or an Origin header. */
const call = (path: string, secret?: string, query: object = {}) => {
  const req = request(context.app.getHttpServer()).get(`/api/v1${path}`).query(query);
  return secret ? req.set('authorization', `Bearer ${secret}`) : req;
};

async function add(browser: Browser, body: object): Promise<ActivityItem> {
  const res = await browser.post('/api/activities').send(body);
  expect(res.status).toBe(201);
  return res.body.data as ActivityItem;
}
const run = { type: 'WORKOUT', workoutType: 'run', durationMinutes: 30 };
const night = { type: 'SLEEP', durationMinutes: 480 };

/** Two workouts and a night in one week, Monday 2 March 2026. */
async function withRecords() {
  const browser = await signup();
  const workout = await add(browser, { ...run, startedAt: '2026-03-02T08:00:00Z' });
  await add(browser, { ...run, startedAt: '2026-03-04T08:00:00Z' });
  const sleep = await add(browser, { ...night, startedAt: '2026-03-03T22:00:00Z' });
  return { browser, workout, sleep };
}
const WEEK = { from: '2026-03-02', to: '2026-03-08' };

describe('API keys', () => {
  it('shows the secret once and stores only its hash', async () => {
    const browser = await signup();
    const key = await createKey(browser);
    expect(key.secret).toMatch(/^liiv_[\w-]{43}$/);
    expect(key.secret.startsWith(key.preview)).toBe(true);
    const row = await prisma.apiKey.findUniqueOrThrow({ where: { id: key.id } });
    expect(JSON.stringify(row)).not.toContain(key.secret);
    const list = await browser.get('/api/developer/keys');
    expect(list.body.data).toHaveLength(1);
    expect(list.text).not.toContain(key.secret);
  });

  it('stops working when rotated, revoked or expired', async () => {
    const browser = await signup();
    const first = await createKey(browser);
    const rotated = (await browser.post(`/api/developer/keys/${first.id}/rotate`)).body
      .data as NewApiKey;
    expect((await call('/profile', first.secret)).status).toBe(401);
    expect((await call('/profile', rotated.secret)).status).toBe(200);

    const past = new Date(Date.now() - 1000);
    await prisma.apiKey.update({ where: { id: first.id }, data: { expiresAt: past } });
    expect((await call('/profile', rotated.secret)).status).toBe(401);
    expect((await browser.post(`/api/developer/keys/${first.id}/rotate`)).status).toBe(404);

    const other = await createKey(browser);
    expect((await browser.delete(`/api/developer/keys/${other.id}`)).status).toBe(200);
    expect((await call('/profile', other.secret)).status).toBe(401);
    expect((await browser.delete(`/api/developer/keys/${other.id}`)).status).toBe(404);
  });

  it('belongs to one user', async () => {
    const [ada, eve] = [await signup(), await signup()];
    const key = await createKey(ada);
    expect((await eve.delete(`/api/developer/keys/${key.id}`)).status).toBe(404);
    expect((await eve.post(`/api/developer/keys/${key.id}/rotate`)).status).toBe(404);
    expect((await eve.get('/api/developer/keys')).body.data).toEqual([]);
    expect((await call('/profile', key.secret)).status).toBe(200);
  });

  it('validates input and limits the number of keys', async () => {
    const browser = await signup();
    const invalid = [
      { name: '', scopes: ['profile:read'], expiresInDays: null },
      { name: 'a', scopes: [], expiresInDays: null },
      { name: 'a', scopes: ['admin'], expiresInDays: null },
      { name: 'a', scopes: ['profile:read'], expiresInDays: 9999 },
    ];
    for (const body of invalid) {
      expect((await browser.post('/api/developer/keys').send(body)).status).toBe(422);
    }
    const { userId } = await prisma.apiKey.findUniqueOrThrow({
      where: { id: (await createKey(browser)).id },
    });
    await prisma.apiKey.createMany({
      data: Array.from({ length: 19 }, () => ({
        userId,
        name: 'x',
        preview: 'x',
        tokenHash: randomUUID(),
        scopes: [],
      })),
    });
    const res = await browser
      .post('/api/developer/keys')
      .send({ name: 'one more', scopes: ['profile:read'], expiresInDays: null });
    expect(res.status).toBe(409);
  });

  it('cannot be managed with a key, and sessions do not open the public API', async () => {
    const browser = await signup();
    const { secret } = await createKey(browser);
    const managed = await request(context.app.getHttpServer())
      .get('/api/developer/keys')
      .set('authorization', `Bearer ${secret}`);
    expect(managed.status).toBe(401);
    expect((await browser.get('/api/v1/profile')).status).toBe(401);
  });

  it('stops with an expired demo', async () => {
    const browser = context.browser();
    await browser.post('/api/demo').send({});
    const { secret, id } = await createKey(browser);
    expect((await call('/activities', secret)).body.data.length).toBeGreaterThan(0);
    const { userId } = await prisma.apiKey.findUniqueOrThrow({ where: { id } });
    await prisma.user.update({ where: { id: userId }, data: { demoExpiresAt: new Date(0) } });
    expect((await call('/activities', secret)).status).toBe(401);
    await prisma.user.deleteMany({ where: { id: userId } });
  });
});

describe('public API', () => {
  it('refuses missing and malformed keys', async () => {
    for (const secret of [undefined, 'nope', `liiv_${'a'.repeat(43)}`]) {
      const res = await call('/profile', secret);
      expect(res.status).toBe(401);
      expect(res.headers['www-authenticate']).toBe('Bearer');
      expect(res.body.error).toMatchObject({ code: 'UNAUTHENTICATED' });
    }
  });

  it('answers every endpoint with full permissions, and none without', async () => {
    const { browser, workout } = await withRecords();
    const { secret } = await createKey(browser);
    for (const { path, scope } of PUBLIC_ENDPOINTS) {
      const url = path.replace('{id}', workout.id);
      const res = await call(url, secret);
      expect([url, res.status]).toEqual([url, 200]);
      expect(res.body.meta.requestId).toBe(res.headers['x-request-id']);
      const others = API_SCOPES.filter((name) =>
        scope === 'any-category' ? name === 'profile:read' : name !== scope,
      );
      const limited = await createKeyFor(browser, others);
      expect([url, (await call(url, limited)).status]).toEqual([url, 403]);
    }
  });

  it('never returns the email address', async () => {
    const { secret } = await createKey(await signup());
    const res = await call('/profile', secret);
    expect(res.body.data).toMatchObject({ displayName: 'Ada', timezone: 'UTC' });
    expect(res.text).not.toContain('@public-api.test');
  });

  it('limits combined endpoints to the categories of the key', async () => {
    const { browser, workout, sleep } = await withRecords();
    const { secret } = await createKey(browser, ['fitness:read']);
    const list = await call('/activities', secret);
    expect((list.body.data as ActivityItem[]).map(({ type }) => type)).toEqual([
      'WORKOUT',
      'WORKOUT',
    ]);
    expect(list.body.meta.pagination.total).toBe(2);
    expect((await call('/activities', secret, { type: 'SLEEP' })).body.data).toEqual([]);
    expect((await call('/activities', secret, { category: 'SLEEP' })).status).toBe(403);
    expect((await call(`/activities/${workout.id}`, secret)).status).toBe(200);
    expect((await call(`/activities/${sleep.id}`, secret)).status).toBe(404);

    const [week] = (await call('/activities/weekly', secret, WEEK)).body.data as Period[];
    expect(week).toEqual({
      start: '2026-03-02',
      total: 2,
      categories: { FITNESS: { count: 2, minutes: 60 } },
    });
  });

  it('reports totals per day, including empty days', async () => {
    const { browser } = await withRecords();
    const { secret } = await createKey(browser, ['fitness:read', 'sleep:read']);
    const days = (await call('/activities/daily', secret, WEEK)).body.data as Period[];
    expect(days.map(({ total }) => total)).toEqual([1, 0, 2, 0, 0, 0, 0]);
    expect(days[2]?.categories).toEqual({
      FITNESS: { count: 1, minutes: 30 },
      SLEEP: { count: 1, minutes: 480 },
    });
    // Without dates: the last 30 days, or 12 weeks.
    expect((await call('/activities/daily', secret)).body.data).toHaveLength(30);
    expect((await call('/activities/weekly', secret)).body.data.length).toBeGreaterThanOrEqual(12);
  });

  it('reads only the data of its owner', async () => {
    const { workout } = await withRecords();
    const { secret } = await createKey(await signup());
    expect((await call('/activities', secret)).body.data).toEqual([]);
    expect((await call(`/activities/${workout.id}`, secret)).status).toBe(404);
  });

  it('summarizes, lists and validates', async () => {
    const { browser } = await withRecords();
    const { secret } = await createKey(browser);
    const summary = (await call('/fitness/summary', secret, { ...WEEK, granularity: 'week' })).body
      .data as CategoryAnalytics;
    expect(summary.stats.find(({ key }) => key === 'workouts')?.value).toBe(2);
    expect(summary.series).toHaveLength(1);
    const page = await call('/fitness/workouts', secret, { pageSize: 1, sort: 'oldest' });
    expect(page.body.data[0].occurredAt).toBe('2026-03-02T08:00:00.000Z');
    expect(page.body.meta.pagination).toEqual({ page: 1, pageSize: 1, total: 2 });
    const invalid = [
      { from: '2026-03-01' },
      { from: '2026-03-02', to: '2026-03-01' },
      { from: '2020-01-01', to: '2026-01-01' },
      { from: 'yesterday', to: 'today' },
    ];
    for (const query of invalid) {
      expect((await call('/fitness/summary', secret, query)).status).toBe(422);
    }
    expect((await call('/activities', secret, { pageSize: 101 })).status).toBe(422);
  });

  it('lists the owner books, filters by status, and respects permissions and privacy', async () => {
    const [ada, eve] = [await signup(), await signup()];
    await add(ada, {
      type: 'READING_SESSION',
      startedAt: '2026-03-02T20:00:00Z',
      bookTitle: 'Dune',
      author: 'Frank Herbert',
      totalPages: 412,
      pagesRead: 40,
      finished: false,
    });
    await add(ada, {
      type: 'READING_SESSION',
      startedAt: '2026-03-03T20:00:00Z',
      bookTitle: 'The Hobbit',
      author: 'J. R. R. Tolkien',
      totalPages: 310,
      pagesRead: 310,
      finished: true,
    });
    const adaKey = await createKey(ada, ['reading:read']);
    const otherScopeKey = await createKey(ada, ['fitness:read']);
    const eveKey = await createKey(eve, ['reading:read']);

    const { userId } = await prisma.apiKey.findUniqueOrThrow({ where: { id: adaKey.id } });
    await prisma.book.create({
      data: { userId, title: 'Foundation', author: 'Isaac Asimov', status: 'PLANNED' },
    });

    const all = (await call('/reading/books', adaKey.secret)).body.data as BookProgress[];
    expect(all.map(({ title, status }) => [title, status])).toEqual([
      ['Dune', 'READING'],
      ['The Hobbit', 'FINISHED'],
      ['Foundation', 'PLANNED'],
    ]);
    expect(all[0]).toMatchObject({ author: 'Frank Herbert', pagesRead: 40, totalPages: 412 });

    const planned = (await call('/reading/books', adaKey.secret, { status: 'PLANNED' })).body
      .data as BookProgress[];
    expect(planned.map(({ title }) => title)).toEqual(['Foundation']);

    const reading = (await call('/reading/books', adaKey.secret, { status: 'READING' })).body
      .data as BookProgress[];
    expect(reading.map(({ title }) => title)).toEqual(['Dune']);

    const finished = (await call('/reading/books', adaKey.secret, { status: 'FINISHED' })).body
      .data as BookProgress[];
    expect(finished.map(({ title }) => title)).toEqual(['The Hobbit']);

    expect((await call('/reading/books', adaKey.secret, { status: 'INVALID' })).status).toBe(422);
    expect((await call('/reading/books', eveKey.secret)).body.data).toEqual([]);
    expect((await call('/reading/books', otherScopeKey.secret)).status).toBe(403);

    await ada.patch('/api/account/privacy').send({ apiCategories: ['FITNESS'] });
    expect((await call('/reading/books', adaKey.secret)).status).toBe(403);
    expect((await call('/reading/books', (await createKey(ada)).secret)).status).toBe(403);
  });

  it('limits each key separately and says when to come back', async () => {
    const browser = await signup();
    const [busy, quiet] = [await createKey(browser), await createKey(browser)];
    const first = await call('/profile', busy.secret);
    expect(first.headers['x-ratelimit-limit']).toBe(String(API_RATE_LIMIT));
    expect(first.headers['x-ratelimit-remaining']).toBe(String(API_RATE_LIMIT - 1));
    for (let sent = 1; sent < API_RATE_LIMIT; sent += 20) {
      await Promise.all(
        Array.from({ length: Math.min(20, API_RATE_LIMIT - sent) }, () =>
          call('/profile', busy.secret),
        ),
      );
    }
    const refused = await call('/profile', busy.secret);
    expect(refused.status).toBe(429);
    expect(refused.body.error.code).toBe('RATE_LIMITED');
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
    expect(refused.headers['x-ratelimit-remaining']).toBe('0');
    expect((await call('/profile', quiet.secret)).status).toBe(200);
  }, 20_000);
});

describe('usage', () => {
  async function usageOf(browser: Browser, requests: number): Promise<ApiUsage> {
    // Requests are recorded after the response, so they can arrive a moment later.
    for (let i = 0; i < 100; i++) {
      const usage = (await browser.get('/api/developer/usage')).body.data as ApiUsage;
      if (usage.recent.length >= requests) return usage;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error('Requests were not recorded');
  }

  it('records requests without their query and keeps them after revoking', async () => {
    const browser = await signup('Asia/Tokyo');
    const key = await createKey(browser, ['fitness:read']);
    await call('/activities', key.secret, { search: 'private words' });
    await call('/sleep/history', key.secret);
    await usageOf(browser, 2);
    const [listed] = (await browser.get('/api/developer/keys')).body.data as ApiKeyInfo[];
    expect(listed).toMatchObject({ requestCount: 2 });
    expect(listed?.lastUsedAt).not.toBeNull();
    await browser.delete(`/api/developer/keys/${key.id}`);

    const usage = await usageOf(browser, 2);
    expect(JSON.stringify(usage)).not.toContain('private');
    expect(usage.recent.map(({ path, status }) => [path, status])).toEqual(
      expect.arrayContaining([
        ['/api/v1/activities', 200],
        ['/api/v1/sleep/history', 403],
      ]),
    );
    expect(usage.daily).toHaveLength(30);
    expect(usage.daily.at(-1)).toMatchObject({ requests: 2, errors: 1 });
    const stranger = (await (await signup()).get('/api/developer/usage')).body.data as ApiUsage;
    expect(stranger.recent).toEqual([]);
    expect(stranger.daily.every(({ requests }) => requests === 0)).toBe(true);
  });

  it('deletes old requests and revoked keys', async () => {
    const browser = await signup();
    const [kept, gone] = [await createKey(browser), await createKey(browser)];
    const old = new Date(Date.now() - 31 * 86_400_000);
    await prisma.apiKey.update({ where: { id: gone.id }, data: { revokedAt: old } });
    await prisma.apiRequest.create({
      data: {
        apiKeyId: kept.id,
        path: '/',
        status: 200,
        durationMs: 1,
        requestId: 'r',
        createdAt: old,
      },
    });
    await context.app.get(MaintenanceService).cleanUp();
    expect(await prisma.apiRequest.count({ where: { apiKeyId: kept.id } })).toBe(0);
    expect(await prisma.apiKey.count({ where: { id: { in: [kept.id, gone.id] } } })).toBe(1);
  });
});

it('documents exactly the endpoints that the portal lists', async () => {
  const res = await request(context.app.getHttpServer()).get('/api/v1/openapi.json');
  const { paths, components } = res.body as {
    paths: Record<string, { get: { summary: string; description: string; security: unknown } }>;
    components: { securitySchemes: object };
  };
  const documented = Object.entries(paths).map(([path, { get }]) => ({
    path: path.replace('/api/v1', ''),
    summary: get.summary,
    scope: get.description.replace('Permission: ', ''),
  }));
  const listed = PUBLIC_ENDPOINTS.map(({ path, summary, scope }) => ({ path, summary, scope }));
  expect(documented).toEqual(listed);
  expect(Object.values(paths).every(({ get }) => get.security)).toBe(true);
  expect(components.securitySchemes).toHaveProperty('bearer');
});

const secrets = new Map<Browser, Map<string, string>>();
/** Reuses keys with the same permissions, to stay below the limit for creating them. */
async function createKeyFor(browser: Browser, scopes: ApiScope[]): Promise<string> {
  const known = secrets.get(browser) ?? new Map<string, string>();
  secrets.set(browser, known);
  const id = scopes.join();
  const secret = known.get(id) ?? (await createKey(browser, scopes)).secret;
  known.set(id, secret);
  return secret;
}
