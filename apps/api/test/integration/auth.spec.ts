import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../src/database/prisma.service';
import { createApp, type TestApp } from './create-app';

const PASSWORD = 'correct horse battery';
let context: TestApp;
let prisma: PrismaService;

beforeAll(async () => {
  context = await createApp();
  prisma = context.app.get(PrismaService);
});
afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { endsWith: '@auth.test' } } });
  await context.close();
});

const newEmail = () => `${randomUUID()}@auth.test`;

async function signup(email = newEmail()) {
  const browser = context.browser();
  const res = await browser
    .post('/api/auth/signup')
    .send({ displayName: 'Ada', email, password: PASSWORD, timezone: 'Asia/Kolkata' });
  expect(res.status).toBe(201);
  return { browser, email, res };
}

function mailedToken(email: string): string {
  const mail = context.outbox.filter((message) => message.to === email).at(-1);
  const token = /#([\w-]+)/.exec(mail?.text ?? '')?.[1];
  if (!token) throw new Error('No token was mailed');
  return token;
}

async function waitForMail(email: string, count: number): Promise<void> {
  for (let i = 0; i < 100; i++) {
    if (context.outbox.filter((message) => message.to === email).length >= count) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error('Mail did not arrive');
}

describe('signup and sessions', () => {
  it('creates an account, normalizes the email and starts a session', async () => {
    const id = randomUUID();
    const { browser, res } = await signup(`  ${id.toUpperCase()}@Auth.test `);
    expect(res.headers['set-cookie']?.[0]).toMatch(/HttpOnly; SameSite=Lax/);
    const account = await browser.get('/api/account');
    expect(account.body.data).toMatchObject({
      email: `${id}@auth.test`,
      displayName: 'Ada',
      timezone: 'Asia/Kolkata',
      emailVerified: false,
      hasPassword: true,
      linkedProviders: [],
    });
    expect(JSON.stringify(account.body)).not.toMatch(/hash/i);
  });

  it('stores neither the password nor the session token', async () => {
    const { email, res } = await signup();
    const cookie = /liiv_session=([^;]+)/.exec(res.headers['set-cookie']?.[0] ?? '')?.[1];
    const user = await prisma.user.findUniqueOrThrow({
      where: { email },
      include: { sessions: true },
    });
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    expect(user.sessions[0]?.tokenHash).not.toBe(cookie);
  });

  it('allows one account per email, even for simultaneous requests', async () => {
    const body = { displayName: 'A', email: newEmail(), password: PASSWORD };
    const responses = await Promise.all(
      [1, 2, 3].map(() => context.browser().post('/api/auth/signup').send(body)),
    );
    expect(responses.map((res) => res.status).sort()).toEqual([201, 409, 409]);
  });

  it('rejects invalid input with field details', async () => {
    const res = await context
      .browser()
      .post('/api/auth/signup')
      .send({ displayName: ' ', email: 'nope', password: 'short', timezone: 'Mars/Base' });
    expect(res.status).toBe(422);
    const paths = (res.body.error.details as { path: string }[]).map((detail) => detail.path);
    expect(paths.sort()).toEqual(['displayName', 'email', 'password', 'timezone']);
  });

  it('answers a wrong password and an unknown email identically', async () => {
    const { email } = await signup();
    const attempt = (address: string) =>
      context.browser().post('/api/auth/login').send({ email: address, password: 'wrong' });
    const [wrong, unknown] = [await attempt(email), await attempt(newEmail())];
    expect([wrong.status, unknown.status]).toEqual([401, 401]);
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
  });

  it('ends the session on the server at logout', async () => {
    const { browser, res } = await signup();
    const stolen = res.headers['set-cookie']?.[0]?.split(';')[0] ?? '';
    expect((await browser.post('/api/auth/logout')).status).toBe(200);
    expect((await context.browser().get('/api/account').set('cookie', stolen)).status).toBe(401);
  });

  it('rejects an expired session', async () => {
    const { browser, email } = await signup();
    await prisma.session.updateMany({
      where: { user: { email } },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await browser.get('/api/account')).status).toBe(401);
  });
});

describe('request protection', () => {
  it.each(['/api/account', '/api/account/sessions'])('%s requires a session', async (path) => {
    expect((await context.browser().get(path)).status).toBe(401);
  });

  it('blocks state changes from another origin or without one', async () => {
    const { browser } = await signup();
    const evil = await browser.post('/api/auth/logout').set('origin', 'https://evil.example');
    const missing = await browser.post('/api/auth/logout').unset('origin');
    expect([evil.status, missing.status]).toEqual([403, 403]);
    expect((await browser.get('/api/account')).status).toBe(200);
  });

  it('limits login attempts per IP and says when to retry', async () => {
    const browser = context.browser();
    const statuses: number[] = [];
    for (let i = 0; i < 21; i++) {
      const res = await browser.post('/api/auth/login').send({ email: 'bad', password: 'x' });
      statuses.push(res.status);
      if (i === 20) expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    }
    expect(statuses.slice(0, 20)).not.toContain(429);
    expect(statuses[20]).toBe(429);
  });

  it('limits guessing against one account across many IPs', async () => {
    const { email } = await signup();
    const attempt = (password: string) =>
      context.browser().post('/api/auth/login').send({ email, password });
    for (let i = 0; i < 10; i++) expect((await attempt('wrong')).status).toBe(401);
    expect((await attempt(PASSWORD)).status).toBe(429);
  });
});

describe('emailed links', () => {
  it('verifies an email once', async () => {
    const { browser, email } = await signup();
    const token = mailedToken(email);
    const verify = () => context.browser().post('/api/auth/verify-email').send({ token });
    expect((await verify()).status).toBe(200);
    expect((await browser.get('/api/account')).body.data.emailVerified).toBe(true);
    expect((await verify()).status).toBe(400);
  });

  it('does not accept a verification token as a reset token', async () => {
    const { email } = await signup();
    const res = await context
      .browser()
      .post('/api/auth/reset-password')
      .send({ token: mailedToken(email), password: 'another password' });
    expect(res.status).toBe(400);
  });

  it('resets a password, signs out everywhere and works once under concurrency', async () => {
    const { browser, email } = await signup();
    await context.browser().post('/api/auth/forgot-password').send({ email });
    await waitForMail(email, 2);
    const body = { token: mailedToken(email), password: 'a brand new password' };
    const results = await Promise.all(
      [1, 2].map(() => context.browser().post('/api/auth/reset-password').send(body)),
    );
    expect(results.map((res) => res.status).sort()).toEqual([200, 400]);
    expect((await browser.get('/api/account')).status).toBe(401);
    const login = (password: string) =>
      context.browser().post('/api/auth/login').send({ email, password });
    expect((await login(PASSWORD)).status).toBe(401);
    expect((await login(body.password)).status).toBe(200);
  });

  it('rejects an expired link', async () => {
    const { email } = await signup();
    await prisma.emailToken.updateMany({
      where: { user: { email } },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const res = await context
      .browser()
      .post('/api/auth/verify-email')
      .send({ token: mailedToken(email) });
    expect(res.status).toBe(400);
  });

  it('does not reveal whether an account exists', async () => {
    const { email } = await signup();
    const ask = (address: string) =>
      context.browser().post('/api/auth/forgot-password').send({ email: address });
    const [known, unknown] = [await ask(email), await ask(newEmail())];
    expect([known.status, unknown.status]).toEqual([202, 202]);
    expect(known.body.data).toEqual(unknown.body.data);
  });
});

describe('account', () => {
  it('updates the profile and validates the timezone', async () => {
    const { browser } = await signup();
    const ok = await browser.patch('/api/account').send({ timezone: 'Europe/Paris' });
    expect(ok.body.data).toMatchObject({ timezone: 'Europe/Paris', displayName: 'Ada' });
    expect((await browser.patch('/api/account').send({ timezone: '+05:30' })).status).toBe(422);
    expect((await browser.patch('/api/account').send({})).status).toBe(422);
  });

  it('changes the password and keeps only the current session', async () => {
    const { browser, email } = await signup();
    const other = context.browser();
    await other.post('/api/auth/login').send({ email, password: PASSWORD });
    const change = (currentPassword: string) =>
      browser
        .post('/api/account/password')
        .send({ currentPassword, newPassword: 'a different password' });
    expect((await change('wrong')).status).toBe(400);
    expect((await change(PASSWORD)).status).toBe(200);
    expect((await browser.get('/api/account')).status).toBe(200);
    expect((await other.get('/api/account')).status).toBe(401);
  });

  it("cannot revoke another user's session", async () => {
    const [alice, bob] = [await signup(), await signup()];
    const sessions = await alice.browser.get('/api/account/sessions');
    const id = String(sessions.body.data[0].id);
    expect((await bob.browser.delete(`/api/account/sessions/${id}`)).status).toBe(404);
    expect((await alice.browser.get('/api/account')).status).toBe(200);
    expect((await alice.browser.delete(`/api/account/sessions/${id}`)).status).toBe(200);
    expect((await alice.browser.get('/api/account')).status).toBe(401);
  });

  it('signs out every other session without touching the current or another user', async () => {
    const alice = await signup();
    const firstOther = context.browser();
    const secondOther = context.browser();
    for (const other of [firstOther, secondOther]) {
      const login = await other
        .post('/api/auth/login')
        .send({ email: alice.email, password: PASSWORD });
      expect(login.status).toBe(200);
    }
    const bob = await signup();

    const res = await alice.browser.delete('/api/account/sessions');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ revoked: 2 });

    expect((await alice.browser.get('/api/account')).status).toBe(200);
    expect((await firstOther.get('/api/account')).status).toBe(401);
    expect((await secondOther.get('/api/account')).status).toBe(401);
    expect((await bob.browser.get('/api/account')).status).toBe(200);

    const user = await prisma.user.findUniqueOrThrow({ where: { email: alice.email } });
    const logs = await prisma.auditLog.findMany({
      where: { userId: user.id, action: 'auth.session_revoked' },
    });
    expect(logs).toHaveLength(1);
    expect(logs[0]?.metadata).toMatchObject({ count: 2 });
    expect((await alice.browser.delete('/api/account/sessions')).body.data).toEqual({ revoked: 0 });
  });
});
