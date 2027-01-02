import { createHmac, randomUUID } from 'node:crypto';
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  type Answer,
  type Dashboard,
  type DeliveryInfo,
  type NewWebhook,
  type Notifications,
  type WebhookInfo,
} from '@liiv/shared';
import request from 'supertest';
import { PrismaService } from '../../src/database/prisma.service';
import { EventsService } from '../../src/modules/events/events.service';
import { WebhooksService } from '../../src/modules/events/webhooks.service';
import { MaintenanceService } from '../../src/modules/maintenance/maintenance.service';
import { createApp, type TestApp } from './create-app';

const PASSWORD = 'long enough password';

/** The user's own program. Tests choose its answer and read what it received. */
let receiver: Server;
let hook: string;
let answer = 200;
let received: { headers: IncomingHttpHeaders; body: string }[] = [];
/** The local model, which shares the same stand-in server. */
let modelInputs: string[] = [];

let context: TestApp;
let strict: TestApp;
let prisma: PrismaService;

beforeAll(async () => {
  receiver = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk: Buffer) => (body += chunk.toString()));
    req.on('end', () => {
      if (req.url === '/api/chat') {
        modelInputs.push(body);
        const content = JSON.stringify({ text: 'You did well.' });
        res.end(JSON.stringify({ message: { content } }));
        return;
      }
      received.push({ headers: req.headers, body });
      res.writeHead(answer, answer === 302 ? { location: '/elsewhere' } : {}).end('ignored');
    });
  });
  await new Promise<void>((resolve) => receiver.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(receiver.address() as AddressInfo).port}`;
  hook = `${base}/hook`;
  context = await createApp({
    env: {
      RUN_WORKERS: true,
      WEBHOOKS_ALLOW_LOCAL: true,
      OLLAMA_URL: base,
      OLLAMA_MODEL: 'tiny',
    },
  });
  strict = await createApp();
  prisma = context.app.get(PrismaService);
});
beforeEach(() => {
  answer = 200;
  received = [];
  modelInputs = [];
});
afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { endsWith: '@ownership.test' } } });
  await Promise.all([context.close(), strict.close()]);
  receiver.close();
});

type Browser = ReturnType<TestApp['browser']>;

async function signup(app = context) {
  const browser = app.browser();
  const email = `${randomUUID()}@ownership.test`;
  const res = await browser
    .post('/api/auth/signup')
    .send({ displayName: 'Ada', email, password: PASSWORD, timezone: 'UTC' });
  expect(res.status).toBe(201);
  const { id } = (await browser.get('/api/account')).body.data as { id: string };
  return { browser, email, userId: id };
}

async function eventually<T>(read: () => Promise<T>, done: (value: T) => boolean): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const value = await read();
    if (done(value)) return value;
    if (attempt === 100) throw new Error(`Timed out: ${JSON.stringify(value)}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

const run = {
  type: 'WORKOUT',
  workoutType: 'run',
  startedAt: '2026-03-02T08:00:00Z',
  durationMinutes: 30,
};
const night = { type: 'SLEEP', startedAt: '2026-03-01T22:00:00Z', durationMinutes: 480 };
const task = { type: 'TASK_COMPLETED', startedAt: '2026-03-03T10:00:00Z' };
const add = async (browser: Browser, body: object) =>
  expect((await browser.post('/api/activities').send(body)).status).toBe(201);

const createWebhook = async (browser: Browser, events: string[]): Promise<NewWebhook> => {
  const res = await browser.post('/api/developer/webhooks').send({ url: hook, events });
  expect(res.status).toBe(201);
  return res.body.data as NewWebhook;
};
const deliveriesOf = async (browser: Browser, id: string) =>
  (await browser.get(`/api/developer/webhooks/${id}/deliveries`)).body.data as DeliveryInfo[];
const notificationsOf = async (browser: Browser) =>
  (await browser.get('/api/notifications')).body.data as Notifications;

describe('export', () => {
  it('contains all of my data, and no secrets or data of others', async () => {
    const { browser, email } = await signup();
    const stranger = await signup();
    await add(stranger.browser, { ...task, title: 'Not yours' });
    await add(browser, run);
    await add(browser, { ...task, title: '=SUM(1,2)' });
    const key = await browser
      .post('/api/developer/keys')
      .send({ name: 'Script', scopes: ['sleep:read'], expiresInDays: 30 });
    const webhook = await createWebhook(browser, ['sync.failed']);

    const res = await browser.get('/api/account/export?format=json');
    expect(res.headers['content-disposition']).toMatch(
      /^attachment; filename="liiv-export-\d{4}-\d\d-\d\d\.json"$/,
    );
    const data = JSON.parse(res.text) as Record<string, unknown[]> & { account: object };
    expect(data.account).toMatchObject({ email, displayName: 'Ada' });
    expect(data.activities).toHaveLength(2);
    expect(data.apiKeys).toMatchObject([{ name: 'Script' }]);
    expect(data.webhooks).toMatchObject([{ url: hook }]);
    for (const secret of [key.body.data.secret as string, webhook.secret, 'argon2', 'Not yours']) {
      expect(res.text).not.toContain(secret);
    }
    expect(res.text).not.toMatch(/hash|credentials|whsec/i);
  });

  it('writes records as CSV, also more than one batch', async () => {
    const { browser, userId } = await signup();
    await add(browser, { ...task, title: '=SUM(1,2)' });
    await prisma.activity.createMany({
      data: Array.from({ length: 1000 }, (_, index) => ({
        userId,
        sourceId: 'manual',
        category: 'PRODUCTIVITY' as const,
        type: 'TASK_COMPLETED' as const,
        title: `Task ${index}`,
        // Equal times must not make records repeat or go missing between batches.
        occurredAt: new Date('2026-04-01T10:00:00Z'),
      })),
    });
    const { text } = await browser.get('/api/account/export?format=csv');
    const lines = text.trim().split('\r\n');
    expect(lines).toHaveLength(1002);
    expect(new Set(lines.map((line) => line.split(',')[0])).size).toBe(1002);
    expect(lines[1]).toContain(`"'=SUM(1,2)"`);
    expect((await browser.get('/api/account/export?format=xml')).status).toBe(422);
    expect((await context.browser().get('/api/account/export?format=csv')).status).toBe(401);
  });

  it('is valid JSON for an empty account', async () => {
    const { browser } = await signup();
    const { text } = await browser.get('/api/account/export?format=json');
    expect((JSON.parse(text) as { activities: unknown[] }).activities).toEqual([]);
  });
});

describe('deleting an account', () => {
  it('needs the email and password, and removes everything', async () => {
    const { browser, email, userId } = await signup();
    const other = await signup();
    await add(browser, run);
    await createWebhook(browser, ['activity.created']);
    await browser.post('/api/dashboards').send({ name: 'Mine' });
    const remove = (body: object) => browser.post('/api/account/delete').send(body);
    expect((await remove({ email: other.email, password: PASSWORD })).status).toBe(400);
    expect((await remove({ email })).status).toBe(400);
    expect((await remove({ email, password: 'wrong password' })).status).toBe(400);
    expect((await browser.get('/api/account')).status).toBe(200);

    expect((await remove({ email, password: PASSWORD })).status).toBe(200);
    expect((await browser.get('/api/account')).status).toBe(401);
    const tables = await prisma.$queryRaw<{ table: string }[]>`
      SELECT table_name AS "table" FROM information_schema.columns
      WHERE table_schema = 'public' AND column_name = 'user_id'`;
    expect(tables.length).toBeGreaterThan(12);
    for (const { table } of tables) {
      const [row] = await prisma.$queryRawUnsafe<{ count: number }[]>(
        `SELECT count(*)::int AS count FROM "${table}" WHERE user_id = $1::uuid`,
        userId,
      );
      expect({ table, count: row?.count }).toEqual({ table, count: 0 });
    }
    expect(context.outbox.at(-1)).toMatchObject({
      to: email,
      subject: 'Your LiiV account was deleted',
    });
    const login = await context
      .browser()
      .post('/api/auth/login')
      .send({ email, password: PASSWORD });
    expect(login.status).toBe(401);
    expect((await other.browser.get('/api/account')).status).toBe(200);
  });

  it('is not for demo workspaces, which cannot have webhooks either', async () => {
    const browser = context.browser();
    await browser.post('/api/demo').send({});
    const { id, email } = (await browser.get('/api/account')).body.data;
    expect((await browser.post('/api/account/delete').send({ email })).status).toBe(403);
    const webhook = { url: hook, events: ['sync.failed'] };
    expect((await browser.post('/api/developer/webhooks').send(webhook)).status).toBe(403);
    await prisma.user.delete({ where: { id } });
  });
});

describe('privacy', () => {
  it('hides categories from every API key at once', async () => {
    const { browser } = await signup();
    await add(browser, run);
    await add(browser, night);
    const { secret } = (
      await browser
        .post('/api/developer/keys')
        .send({ name: 'k', scopes: ['fitness:read', 'sleep:read'], expiresInDays: 30 })
    ).body.data;
    const call = (path: string) =>
      request(context.app.getHttpServer())
        .get(`/api/v1${path}`)
        .set('authorization', `Bearer ${secret}`);
    expect((await call('/activities')).body.data).toHaveLength(2);

    await browser.patch('/api/account/privacy').send({ apiCategories: ['FITNESS'] });
    expect((await browser.get('/api/account/privacy')).body.data).toEqual({
      apiCategories: ['FITNESS'],
      aiCategories: ['CODING', 'FITNESS', 'SLEEP', 'READING', 'PRODUCTIVITY'],
    });
    const list = await call('/activities');
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data).toMatchObject([{ category: 'FITNESS' }]);
    const refused = await call('/sleep/summary');
    expect(refused.status).toBe(403);
    expect(refused.body.error.message).toContain('privacy settings');
    await browser.patch('/api/account/privacy').send({ apiCategories: [] });
    expect((await call('/activities')).status).toBe(403);
  });

  it('keeps private categories from the language model', async () => {
    const { browser } = await signup();
    const now = new Date(Date.now() - 3 * 3_600_000).toISOString();
    await add(browser, { ...run, startedAt: now });
    await add(browser, { ...night, startedAt: now, durationMinutes: 61 });
    await browser.patch('/api/insights/settings').send({ useModel: true });
    await browser.patch('/api/account/privacy').send({ aiCategories: ['FITNESS'] });
    const ask = async (question: string) =>
      (await browser.post('/api/insights/questions').send({ question })).body.data as Answer;

    expect(await ask('How much did I sleep?')).toMatchObject({
      writtenBy: 'rules',
      modelRejected: false,
    });
    expect(modelInputs).toHaveLength(0);
    const summary = await ask('How am I doing?');
    expect(summary.writtenBy).toBe('model');
    expect(summary.sources).toMatchObject([{ category: 'FITNESS' }]);
    expect(modelInputs).toHaveLength(1);
    expect(modelInputs[0]).toContain('Workout');
    expect(modelInputs[0]).not.toMatch(/Average sleep|1h 1m|Nights/);
  });
});

describe('webhooks', () => {
  it('sends signed events without personal content', async () => {
    const { browser } = await signup();
    const { id, secret } = await createWebhook(browser, ['activity.created']);
    expect(secret).toMatch(/^whsec_/);
    await add(browser, { ...task, title: 'A private title' });
    const [delivery] = await eventually(
      () => deliveriesOf(browser, id),
      ([first]) => first?.status === 'SUCCEEDED',
    );
    expect(delivery).toMatchObject({ event: 'activity.created', attempts: 1, responseStatus: 200 });
    const { headers, body } = received[0]!;
    const [, timestamp, signature] = /^t=(\d+),v1=(\w+)$/.exec(
      headers['liiv-signature'] as string,
    )!;
    const expected = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
    expect(signature).toBe(expected);
    expect(JSON.parse(body)).toMatchObject({
      id: delivery!.id,
      type: 'activity.created',
      data: { category: 'PRODUCTIVITY', activityType: 'TASK_COMPLETED' },
    });
    expect(body).not.toContain('private title');
    const list = await browser.get('/api/developer/webhooks');
    expect(list.text).not.toContain(secret);
    const stored = await prisma.webhook.findUniqueOrThrow({ where: { id } });
    expect(stored.secret).not.toContain(secret);
  });

  it('sends only chosen events, and none about private categories', async () => {
    const { browser } = await signup();
    const reports = await createWebhook(browser, ['report.created']);
    const entries = await createWebhook(browser, ['activity.created']);
    await browser.patch('/api/account/privacy').send({ apiCategories: ['FITNESS'] });
    await add(browser, night);
    await add(browser, run);
    const sent = await eventually(
      () => deliveriesOf(browser, entries.id),
      (rows) => rows.length > 0,
    );
    expect(sent).toHaveLength(1);
    expect(await deliveriesOf(browser, reports.id)).toEqual([]);
  });

  it.each([500, 302])('tries again after status %i, then succeeds', async (status) => {
    const { browser } = await signup();
    const { id } = await createWebhook(browser, ['sync.failed']);
    answer = status;
    expect((await browser.post(`/api/developer/webhooks/${id}/test`)).status).toBe(202);
    await eventually(
      () => deliveriesOf(browser, id),
      ([first]) => first?.responseStatus === status && first.status === 'PENDING',
    );
    answer = 204;
    const [done] = await eventually(
      () => deliveriesOf(browser, id),
      ([first]) => first?.status === 'SUCCEEDED',
    );
    expect(done!.attempts).toBeGreaterThan(1);
    expect(done!.error).toBeNull();
  });

  it('gives up after the last attempt, and switches off after many failures', async () => {
    const { browser } = await signup();
    const { id } = await createWebhook(browser, ['sync.failed']);
    await prisma.webhook.update({ where: { id }, data: { failures: 9 } });
    answer = 500;
    // The queue lost this delivery after four attempts. The clean-up finds it.
    const { id: lost } = await prisma.webhookDelivery.create({
      data: {
        webhookId: id,
        event: 'ping',
        data: {},
        attempts: 4,
        createdAt: new Date(Date.now() - 3_600_000),
      },
    });
    await context.app.get(WebhooksService).requeueLost();
    const [failed] = await eventually(
      () => deliveriesOf(browser, id),
      ([first]) => first?.status === 'FAILED',
    );
    expect(failed).toMatchObject({ id: lost, attempts: 5, responseStatus: 500 });
    const { unread, items } = await eventually(
      () => notificationsOf(browser),
      (value) => value.unread > 0,
    );
    expect(unread).toBe(1);
    expect(items[0]).toMatchObject({ tone: 'problem', title: 'A webhook was switched off' });
    const [webhook] = (await browser.get('/api/developer/webhooks')).body.data as WebhookInfo[];
    expect(webhook?.enabled).toBe(false);
    expect((await browser.post(`/api/developer/webhooks/${id}/test`)).status).toBe(409);
    await browser.patch(`/api/developer/webhooks/${id}`).send({ enabled: true });
    expect((await browser.post(`/api/developer/webhooks/${id}/test`)).status).toBe(202);
  });

  it('resends a failed delivery as a new delivery with a valid signature, keeping the old row', async () => {
    const { browser } = await signup();
    const { id, secret } = await createWebhook(browser, ['activity.created']);
    const data = {
      activityId: randomUUID(),
      activityType: 'TASK_COMPLETED',
      category: 'PRODUCTIVITY',
    };
    const failed = await prisma.webhookDelivery.create({
      data: {
        webhookId: id,
        event: 'activity.created',
        data,
        status: 'FAILED',
        attempts: 5,
        responseStatus: 500,
        error: 'The address answered with status 500.',
        createdAt: new Date(Date.now() - 60_000),
      },
    });
    const res = await browser.post(`/api/developer/webhooks/${id}/deliveries/${failed.id}/resend`);
    expect(res.status).toBe(202);
    const resent = res.body.data as DeliveryInfo;
    expect(resent.id).not.toBe(failed.id);
    const rows = await eventually(
      () => deliveriesOf(browser, id),
      ([first]) => first?.id === resent.id && first.status === 'SUCCEEDED',
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      id: resent.id,
      event: 'activity.created',
      status: 'SUCCEEDED',
    });
    expect(rows[1]).toMatchObject({ id: failed.id, event: 'activity.created', status: 'FAILED' });
    const hit = received.find((entry) => {
      const parsed = JSON.parse(entry.body) as { id?: string };
      return parsed.id === resent.id;
    });
    expect(hit).toBeDefined();
    const { headers, body } = hit!;
    const [, timestamp, signature] = /^t=(\d+),v1=(\w+)$/.exec(
      headers['liiv-signature'] as string,
    )!;
    const expected = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
    expect(signature).toBe(expected);
    expect(JSON.parse(body)).toMatchObject({ id: resent.id, type: 'activity.created', data });
  });

  it('refuses to resend non-failed deliveries and deliveries on a switched-off webhook', async () => {
    const { browser } = await signup();
    const { id } = await createWebhook(browser, ['sync.failed']);
    const make = (status: 'PENDING' | 'SUCCEEDED' | 'FAILED') =>
      prisma.webhookDelivery.create({
        data: {
          webhookId: id,
          event: 'ping',
          data: { message: 'This is a test from LiiV.' },
          status,
        },
      });
    const pending = await make('PENDING');
    const succeeded = await make('SUCCEEDED');
    const failed = await make('FAILED');
    const resend = (deliveryId: string) =>
      browser.post(`/api/developer/webhooks/${id}/deliveries/${deliveryId}/resend`);
    expect((await resend(pending.id)).status).toBe(409);
    expect((await resend(succeeded.id)).status).toBe(409);
    await browser.patch(`/api/developer/webhooks/${id}`).send({ enabled: false });
    expect((await resend(failed.id)).status).toBe(409);
    expect(await deliveriesOf(browser, id)).toHaveLength(3);
  });

  it('refuses to resend when privacy settings hide the category or the event is unknown', async () => {
    const { browser } = await signup();
    const { id } = await createWebhook(browser, [
      'activity.created',
      'import.completed',
      'sync.failed',
      'report.created',
    ]);
    const make = (event: string, data: Record<string, string | number>) =>
      prisma.webhookDelivery.create({
        data: { webhookId: id, event, data, status: 'FAILED', attempts: 5 },
      });
    const activity = await make('activity.created', {
      activityId: randomUUID(),
      activityType: 'SLEEP',
      category: 'SLEEP',
    });
    const csvImport = await make('import.completed', {
      importId: randomUUID(),
      kind: 'sleep',
      imported: 1,
      invalid: 0,
    });
    const sync = await make('sync.failed', { provider: 'google_calendar', runId: randomUUID() });
    const unknown = await make('unknown.event', {});
    const ping = await make('ping', { message: 'This is a test from LiiV.' });
    const report = await make('report.created', {
      reportId: randomUUID(),
      weekStart: '2026-03-02',
    });
    await browser.patch('/api/account/privacy').send({ apiCategories: ['FITNESS'] });
    const resend = (deliveryId: string) =>
      browser.post(`/api/developer/webhooks/${id}/deliveries/${deliveryId}/resend`);
    for (const row of [activity, csvImport, sync, unknown]) {
      expect((await resend(row.id)).status).toBe(403);
    }
    const pingRes = await resend(ping.id);
    const reportRes = await resend(report.id);
    expect(pingRes.status).toBe(202);
    expect(reportRes.status).toBe(202);
    const resentPing = pingRes.body.data as DeliveryInfo;
    const resentReport = reportRes.body.data as DeliveryInfo;
    const rows = await eventually(
      () => deliveriesOf(browser, id),
      (list) => list.filter((row) => row.status === 'SUCCEEDED').length === 2,
    );
    expect(rows).toHaveLength(8);
    const sentIds = new Set(
      received.map((entry) => (JSON.parse(entry.body) as { id?: string }).id),
    );
    expect(sentIds.has(resentPing.id)).toBe(true);
    expect(sentIds.has(resentReport.id)).toBe(true);
    for (const refused of [activity, csvImport, sync, unknown]) {
      expect(sentIds.has(refused.id)).toBe(false);
    }
  });

  it("refuses to resend another user's delivery or a delivery of another webhook", async () => {
    const mine = await signup();
    const first = await createWebhook(mine.browser, ['sync.failed']);
    const second = await createWebhook(mine.browser, ['sync.failed']);
    const d1 = await prisma.webhookDelivery.create({
      data: { webhookId: first.id, event: 'ping', data: { message: 'a' }, status: 'FAILED' },
    });
    const d2 = await prisma.webhookDelivery.create({
      data: { webhookId: second.id, event: 'ping', data: { message: 'b' }, status: 'FAILED' },
    });
    const stranger = (await signup()).browser;
    expect(
      (await stranger.post(`/api/developer/webhooks/${first.id}/deliveries/${d1.id}/resend`))
        .status,
    ).toBe(404);
    expect(
      (await mine.browser.post(`/api/developer/webhooks/${first.id}/deliveries/${d2.id}/resend`))
        .status,
    ).toBe(404);
    expect(await deliveriesOf(mine.browser, first.id)).toHaveLength(1);
    expect(await deliveriesOf(mine.browser, second.id)).toHaveLength(1);
  });

  it('refuses to resend when the webhook no longer receives that event', async () => {
    const { browser } = await signup();
    const { id } = await createWebhook(browser, ['sync.failed']);
    const failed = await prisma.webhookDelivery.create({
      data: {
        webhookId: id,
        event: 'activity.created',
        data: {
          activityId: randomUUID(),
          activityType: 'TASK_COMPLETED',
          category: 'PRODUCTIVITY',
        },
        status: 'FAILED',
        attempts: 5,
      },
    });
    const res = await browser.post(`/api/developer/webhooks/${id}/deliveries/${failed.id}/resend`);
    expect(res.status).toBe(409);
    expect(await deliveriesOf(browser, id)).toHaveLength(1);
  });

  it('refuses private addresses, and webhooks of other users', async () => {
    const { browser } = await signup(strict);
    for (const url of [hook, 'https://192.168.1.1/', 'https://[::1]/', 'http://example.com/']) {
      const res = await browser
        .post('/api/developer/webhooks')
        .send({ url, events: ['sync.failed'] });
      expect(res.status).toBe(422);
    }
    const mine = await signup();
    const { id } = await createWebhook(mine.browser, ['sync.failed']);
    const stranger = (await signup()).browser;
    const path = `/api/developer/webhooks/${id}`;
    expect((await stranger.get(`${path}/deliveries`)).status).toBe(404);
    expect((await stranger.post(`${path}/test`)).status).toBe(404);
    expect((await stranger.patch(path).send({ enabled: false })).status).toBe(404);
    expect((await stranger.delete(path)).status).toBe(404);
    expect((await mine.browser.delete(path)).status).toBe(200);
  });

  it('are limited to five', async () => {
    const { browser } = await signup();
    for (let count = 0; count < 5; count++) await createWebhook(browser, ['sync.failed']);
    const sixth = await browser
      .post('/api/developer/webhooks')
      .send({ url: hook, events: ['sync.failed'] });
    expect(sixth.status).toBe(409);
  });
});

describe('notifications', () => {
  it('tell about imports but not about reports on request, and can be read', async () => {
    const { browser } = await signup();
    const csv = 'start,type,duration_minutes\n2026-01-05 07:30,run,32\n';
    await browser
      .post('/api/imports?kind=fitness&fileName=runs.csv')
      .set('content-type', 'text/csv')
      .send(csv);
    const { items } = await eventually(
      () => notificationsOf(browser),
      ({ unread }) => unread === 1,
    );
    expect(items[0]).toMatchObject({
      title: 'Import finished',
      detail: 'runs.csv: 1 added, 0 not readable.',
      read: false,
    });
    await browser.post('/api/notifications/read');
    expect(await notificationsOf(browser)).toMatchObject({ unread: 0, items: [{ read: true }] });
    expect((await notificationsOf((await signup()).browser)).items).toEqual([]);

    // On request, the user is already looking at the report.
    const lastWeek = new Date(Date.now() - 7 * 86_400_000).toISOString();
    await add(browser, { ...run, startedAt: lastWeek });
    await browser.post('/api/insights/reports');
    expect((await notificationsOf(browser)).unread).toBe(0);
  });

  it('warn once about an expiring key', async () => {
    const { browser } = await signup();
    const { id } = (
      await browser
        .post('/api/developer/keys')
        .send({ name: 'Widget', scopes: ['sleep:read'], expiresInDays: 30 })
    ).body.data;
    const maintenance = context.app.get(MaintenanceService);
    await maintenance.cleanUp();
    expect((await notificationsOf(browser)).unread).toBe(0);
    const soon = new Date(Date.now() + 86_400_000);
    await prisma.apiKey.update({ where: { id }, data: { expiresAt: soon } });
    await maintenance.cleanUp();
    await maintenance.cleanUp();
    expect((await notificationsOf(browser)).items).toMatchObject([
      { title: 'An API key expires soon' },
    ]);
  });

  it('never stop the work they are about', async () => {
    const events = context.app.get(EventsService);
    const missing = randomUUID();
    const notification = { tone: 'INFO' as const, title: 't', detail: 'd', href: '/' };
    await expect(
      events.emit(missing, { type: 'sync.failed', data: {} }, notification),
    ).resolves.toBeUndefined();
  });
});

describe('dashboards', () => {
  it('can be created, arranged and deleted by their owner only', async () => {
    const { browser } = await signup();
    const created = await browser.post('/api/dashboards').send({ name: ' Mornings ' });
    expect(created.body.data).toMatchObject({ name: 'Mornings', widgets: [] });
    const { id } = created.body.data as Dashboard;
    const widgets = [
      { id: 'a', type: 'stat', category: 'SLEEP', stat: 'avgSleepMinutes' },
      { id: 'b', type: 'calendar', category: null },
    ];
    const path = `/api/dashboards/${id}`;
    expect((await browser.put(path).send({ name: 'Days', widgets })).status).toBe(200);
    expect((await browser.get(path)).body.data).toMatchObject({ name: 'Days', widgets });
    const wrong = [{ id: 'a', type: 'stat', category: 'SLEEP', stat: 'commits' }];
    expect((await browser.put(path).send({ name: 'Days', widgets: wrong })).status).toBe(422);

    const stranger = (await signup()).browser;
    expect((await stranger.get(path)).status).toBe(404);
    expect((await stranger.put(path).send({ name: 'x', widgets: [] })).status).toBe(404);
    expect((await stranger.delete(path)).status).toBe(404);
    expect((await stranger.get('/api/dashboards')).body.data).toEqual([]);
    expect((await browser.delete(path)).status).toBe(200);
    expect((await browser.get('/api/dashboards')).body.data).toEqual([]);
  });

  it('are limited to ten', async () => {
    const { browser } = await signup();
    const create = () => browser.post('/api/dashboards').send({ name: 'x' });
    for (let count = 0; count < 10; count++) expect((await create()).status).toBe(201);
    expect((await create()).status).toBe(409);
  });
});
