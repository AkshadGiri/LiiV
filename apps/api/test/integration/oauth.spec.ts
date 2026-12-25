import { createHash, randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { PrismaService } from '../../src/database/prisma.service';
import { createApp, ORIGIN, type TestApp } from './create-app';

interface Identity {
  id: number;
  email: string;
  verified: boolean;
}

/** A stand-in for GitHub and Google that enforces PKCE like the real services. */
let provider: Server;
let context: TestApp;
let prisma: PrismaService;
let identity: Identity;
let challenge: string | null;

beforeAll(async () => {
  provider = createServer((req, res) => {
    const reply = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (req.url === '/token') {
      let raw = '';
      req.on('data', (chunk: Buffer) => (raw += chunk.toString()));
      req.on('end', () => {
        const form = new URLSearchParams(raw);
        const hash = createHash('sha256')
          .update(form.get('code_verifier') ?? '')
          .digest('base64url');
        const valid = form.get('client_secret') === 'secret' && hash === challenge;
        // GitHub reports failures with status 200.
        reply(200, valid ? { access_token: 'provider-token' } : { error: 'bad_code' });
      });
      return;
    }
    if (req.headers.authorization !== 'Bearer provider-token') return reply(401, {});
    const { id, email, verified } = identity;
    if (req.url === '/user') return reply(200, { id, login: 'ada', name: null });
    if (req.url === '/user/emails') {
      return reply(200, [
        { email: 'other@oauth.test', primary: false, verified: true },
        { email, primary: true, verified },
      ]);
    }
    if (req.url === '/v1/userinfo') {
      return reply(200, { sub: String(id), email, email_verified: verified, name: 'Ada L' });
    }
    return reply(404, {});
  });
  await new Promise<void>((resolve) => provider.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(provider.address() as AddressInfo).port}`;
  const endpoints = { authorizeUrl: `${base}/authorize`, tokenUrl: `${base}/token`, apiUrl: base };
  context = await createApp({
    env: {
      GITHUB_CLIENT_ID: 'id',
      GITHUB_CLIENT_SECRET: 'secret',
      GOOGLE_CLIENT_ID: 'id',
      GOOGLE_CLIENT_SECRET: 'secret',
    },
    oauthEndpoints: { github: endpoints, google: endpoints },
  });
  prisma = context.app.get(PrismaService);
});
afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { endsWith: '@oauth.test' } } });
  await context.close();
  await new Promise((resolve) => provider.close(resolve));
});
beforeEach(() => {
  identity = {
    id: Math.floor(Math.random() * 1e12),
    email: `${randomUUID()}@oauth.test`,
    verified: true,
  };
});

type Browser = ReturnType<TestApp['browser']>;

async function start(browser: Browser, name = 'github') {
  const res = await browser.get(`/api/auth/oauth/${name}/start`);
  expect(res.status).toBe(302);
  const url = new URL(res.headers.location ?? '');
  challenge = url.searchParams.get('code_challenge');
  expect(url.searchParams.get('redirect_uri')).toBe(`${ORIGIN}/api/auth/oauth/${name}/callback`);
  return url.searchParams.get('state') ?? '';
}

async function finish(browser: Browser, query: Record<string, string>, name = 'github') {
  const res = await browser.get(`/api/auth/oauth/${name}/callback`).query(query);
  expect(res.status).toBe(302);
  return res.headers.location;
}

async function signIn(browser = context.browser(), name = 'github') {
  const state = await start(browser, name);
  return { browser, location: await finish(browser, { code: 'c', state }, name) };
}

const loginError = (code: string) => `${ORIGIN}/login?error=${code}`;

describe('OAuth sign-in', () => {
  it.each(['github', 'google'])('creates a verified account through %s', async (name) => {
    const { browser, location } = await signIn(context.browser(), name);
    expect(location).toBe(`${ORIGIN}/overview`);
    expect((await browser.get('/api/account')).body.data).toMatchObject({
      email: identity.email,
      emailVerified: true,
      hasPassword: false,
      linkedProviders: [name],
    });
  });

  it('returns to the same account, even if the provider email changed', async () => {
    const first = await signIn();
    const { id } = (await first.browser.get('/api/account')).body.data;
    identity.email = `${randomUUID()}@oauth.test`;
    const second = await signIn();
    expect((await second.browser.get('/api/account')).body.data.id).toBe(id);
  });

  it('links to an existing account only when its email is verified', async () => {
    const owner = context.browser();
    await owner
      .post('/api/auth/signup')
      .send({ displayName: 'A', email: identity.email, password: 'long enough password' });
    expect((await signIn()).location).toBe(loginError('oauth_account_exists'));

    await prisma.user.update({
      where: { email: identity.email },
      data: { emailVerifiedAt: new Date() },
    });
    expect((await signIn()).location).toBe(`${ORIGIN}/overview`);
    expect((await owner.get('/api/account')).body.data.linkedProviders).toEqual(['github']);
  });

  it('refuses an unverified provider email', async () => {
    identity.verified = false;
    expect((await signIn()).location).toBe(loginError('oauth_email_unverified'));
  });

  it('rejects a state that belongs to another browser', async () => {
    const state = await start(context.browser());
    expect(await finish(context.browser(), { code: 'c', state })).toBe(loginError('oauth_expired'));
  });

  it('accepts each state once and only for its own provider', async () => {
    const browser = context.browser();
    const state = await start(browser);
    const cookie = `liiv_oauth_state=${state}`;
    const callback = (name: string) =>
      context
        .browser()
        .get(`/api/auth/oauth/${name}/callback`)
        .set('cookie', cookie)
        .query({ code: 'c', state });
    expect((await callback('github')).headers.location).toBe(`${ORIGIN}/overview`);
    expect((await callback('github')).headers.location).toBe(loginError('oauth_expired'));

    const other = await start(context.browser());
    const mixed = await context
      .browser()
      .get('/api/auth/oauth/google/callback')
      .set('cookie', `liiv_oauth_state=${other}`)
      .query({ code: 'c', state: other });
    expect(mixed.headers.location).toBe(loginError('oauth_expired'));
  });

  it('reports a cancelled sign-in and a failed code exchange', async () => {
    const browser = context.browser();
    const cancelled = await start(browser);
    expect(await finish(browser, { error: 'access_denied', state: cancelled })).toBe(
      loginError('oauth_cancelled'),
    );
    const failed = await start(browser);
    challenge = 'mismatch';
    expect(await finish(browser, { code: 'c', state: failed })).toBe(loginError('oauth_failed'));
  });
});

it('hides providers without credentials', async () => {
  const plain = await createApp();
  try {
    const options = await plain.browser().get('/api/auth/options');
    expect(options.body.data).toEqual({ google: false, github: false });
    expect((await plain.browser().get('/api/auth/oauth/github/start')).status).toBe(404);
  } finally {
    await plain.close();
  }
});
