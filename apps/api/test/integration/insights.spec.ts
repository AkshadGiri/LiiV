import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  addDays,
  type Answer,
  type Insights,
  type InsightSettings,
  lastFullWeek,
  localDate,
  type Notifications,
  type Report,
} from '@liiv/shared';
import request from 'supertest';
import { PrismaService } from '../../src/database/prisma.service';
import { InsightsService } from '../../src/modules/insights/insights.service';
import { createApp, type TestApp } from './create-app';

/** Stands in for Ollama. Tests set the reply and read what was sent. */
let reply: () => { status?: number; body: unknown };
let received: { path: string; body: { model: string; messages: { content: string }[] } }[] = [];
let ollama: Server;
let context: TestApp;
let withModel: TestApp;
let prisma: PrismaService;
const demoIds: string[] = [];

const says = (text: string) => () => ({
  body: { message: { role: 'assistant', content: JSON.stringify({ text }) }, done: true },
});

beforeAll(async () => {
  ollama = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk: Buffer) => (body += chunk.toString()));
    req.on('end', () => {
      received.push({ path: req.url!, body: JSON.parse(body) });
      const { status = 200, body: answer } = reply();
      res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(answer));
    });
  });
  await new Promise<void>((resolve) => ollama.listen(0, '127.0.0.1', resolve));
  const { port } = ollama.address() as AddressInfo;
  context = await createApp();
  withModel = await createApp({
    env: { OLLAMA_URL: `http://127.0.0.1:${port}`, OLLAMA_MODEL: 'tiny' },
  });
  prisma = context.app.get(PrismaService);
});
beforeEach(() => {
  received = [];
  reply = says('You did well.');
});
afterAll(async () => {
  await prisma.user.deleteMany({
    where: { OR: [{ email: { endsWith: '@insights.test' } }, { id: { in: demoIds } }] },
  });
  await Promise.all([context.close(), withModel.close()]);
  ollama.close();
});

type Browser = ReturnType<TestApp['browser']>;

async function signup(app = context): Promise<Browser> {
  const browser = app.browser();
  const res = await browser.post('/api/auth/signup').send({
    displayName: 'Ada',
    email: `${randomUUID()}@insights.test`,
    password: 'long enough password',
    timezone: 'UTC',
  });
  expect(res.status).toBe(201);
  return browser;
}

const today = localDate(new Date(), 'UTC');
const lastWeek = lastFullWeek(today);

/** Three workouts of 40 minutes last week, and three of 20 minutes the week before. */
async function addWorkouts(browser: Browser): Promise<void> {
  for (const [start, durationMinutes] of [
    [lastWeek.from, 40],
    [addDays(lastWeek.from, -7), 20],
  ] as const) {
    for (const day of [0, 1, 3]) {
      const res = await browser.post('/api/activities').send({
        type: 'WORKOUT',
        workoutType: 'run',
        startedAt: `${addDays(start, day)}T08:00:00Z`,
        durationMinutes,
      });
      expect(res.status).toBe(201);
    }
  }
}

const ask = async (browser: Browser, question: string): Promise<Answer> => {
  const res = await browser.post('/api/insights/questions').send({ question });
  expect(res.status).toBe(200);
  return res.body.data as Answer;
};

describe('findings', () => {
  it('explains a period with its sources, and updates when records change', async () => {
    const browser = await signup();
    const read = async () =>
      (await browser.get('/api/insights').query(lastWeek)).body.data as Insights;
    expect((await read()).findings).toEqual([]);
    await addWorkouts(browser);
    const insights = await read();
    expect(insights.findings.map(({ title }) => title)).toEqual([
      'Records on 3 of 7 days',
      'Workout time up 100%',
    ]);
    expect(insights.sources).toEqual([
      { category: 'FITNESS', name: expect.any(String) as string, records: 3 },
    ]);
  });

  it('works on a full history, such as a demo', async () => {
    const browser = context.browser();
    await browser.post('/api/demo').send({});
    demoIds.push((await browser.get('/api/account')).body.data.id);
    const query = { from: addDays(today, -89), to: today };
    const insights = (await browser.get('/api/insights').query(query)).body.data as Insights;
    expect(insights.findings.length).toBeGreaterThan(2);
    expect(insights.sources.every(({ name }) => /demo/i.test(name))).toBe(true);
    const relation = await ask(browser, 'Does my sleep relate to my workouts?');
    expect(relation.answer).toMatch(/both recorded/);
  });

  it('gives an API key only what it may read', async () => {
    const browser = await signup();
    await addWorkouts(browser);
    const read = async (scopes: string[]) => {
      const body = { name: 'k', scopes, expiresInDays: 30 };
      const { secret } = (await browser.post('/api/developer/keys').send(body)).body.data;
      return request(context.app.getHttpServer())
        .get('/api/v1/insights')
        .query(lastWeek)
        .set('authorization', `Bearer ${secret}`);
    };
    expect((await read(['fitness:read'])).body.data.findings).toHaveLength(2);
    expect((await read(['sleep:read'])).body.data).toMatchObject({ findings: [], sources: [] });
    expect((await read(['profile:read'])).status).toBe(403);
  });
});

describe('questions', () => {
  it('answers from the records, and keeps a private history that can be deleted', async () => {
    const browser = await signup();
    await addWorkouts(browser);
    const answer = await ask(browser, 'How long were my workouts last week?');
    expect(answer).toMatchObject({ range: lastWeek, writtenBy: 'rules', modelRejected: false });
    expect(answer.answer).toContain('Workout time: 2h.');
    expect(answer.answer).toContain('it was 1h (+100%)');
    expect(answer.sources).toHaveLength(1);

    const stranger = await signup();
    expect((await stranger.get('/api/insights/questions')).body.data).toEqual([]);
    await stranger.delete('/api/insights/questions');
    expect((await browser.get('/api/insights/questions')).body.data).toEqual([answer]);
    await browser.delete('/api/insights/questions');
    expect((await browser.get('/api/insights/questions')).body.data).toEqual([]);
  });

  it('needs a session and a real question, and has a daily limit', async () => {
    const send = (browser: Browser, question: string) =>
      browser.post('/api/insights/questions').send({ question });
    expect((await send(context.browser(), 'How many commits?')).status).toBe(401);
    const browser = await signup();
    expect((await send(browser, ' ? ')).status).toBe(422);
    expect((await send(browser, 'x'.repeat(301))).status).toBe(422);
    const results = [];
    for (let sent = 0; sent < 51; sent += 17) {
      results.push(
        ...(await Promise.all(
          Array.from({ length: 17 }, () => send(browser, 'How many commits?')),
        )),
      );
    }
    expect(results.filter(({ status }) => status === 200)).toHaveLength(50);
    expect(results.filter(({ status }) => status === 429)).toHaveLength(1);
  }, 30_000);
});

describe('local model', () => {
  const allow = (browser: Browser, useModel = true) =>
    browser.patch('/api/insights/settings').send({ useModel });
  const QUESTION = 'How long were my workouts last week?';

  it('is off until the user allows it, and can be turned off again', async () => {
    const browser = await signup(withModel);
    const settings = async () =>
      (await browser.get('/api/insights/settings')).body.data as InsightSettings;
    expect(await settings()).toEqual({ model: 'tiny', useModel: false });
    await ask(browser, QUESTION);
    await allow(browser);
    await allow(browser, false);
    await ask(browser, QUESTION);
    expect(received).toHaveLength(0);
    const without = (await (await signup()).get('/api/insights/settings')).body.data;
    expect(without).toEqual({ model: null, useModel: false });
  });

  it('words an answer from calculated facts only', async () => {
    const browser = await signup(withModel);
    await addWorkouts(browser);
    await allow(browser);
    reply = says('You trained for 2h last week, up from 1h.');
    expect(await ask(browser, QUESTION)).toMatchObject({
      answer: 'You trained for 2h last week, up from 1h.',
      writtenBy: 'model',
      model: 'tiny',
    });
    expect(received[0]?.path).toBe('/api/chat');
    const sent = JSON.stringify(received[0]?.body);
    expect(sent).toContain('Workout time: 2h');
    expect(sent).not.toMatch(/@insights\.test|Ada/);
  });

  it.each([
    ['invents a number', says('You trained for 9h last week.')],
    ['claims a cause', says('You trained for 2h because you slept well.')],
    ['fails', () => ({ status: 500, body: { error: 'out of memory' } })],
    ['breaks the format', () => ({ body: { message: { content: 'Sure! Here you go' } } })],
  ])('is ignored when it %s', async (_, answer) => {
    const browser = await signup(withModel);
    await addWorkouts(browser);
    await allow(browser);
    reply = answer;
    const result = await ask(browser, QUESTION);
    expect(result).toMatchObject({ writtenBy: 'rules', model: null, modelRejected: true });
    expect(result.answer).toContain('Workout time: 2h.');
  });
});

describe('weekly reports', () => {
  const reportsOf = async (browser: Browser) =>
    (await browser.get('/api/insights/reports')).body.data as Report[];

  it('summarizes the last full week, and replaces it when written again', async () => {
    const browser = await signup();
    expect((await browser.post('/api/insights/reports')).status).toBe(409);
    await addWorkouts(browser);
    const report = (await browser.post('/api/insights/reports')).body.data as Report;
    expect(report).toMatchObject({
      range: lastWeek,
      stats: [{ key: 'activeMinutes', value: 120, previous: 60 }],
    });
    expect(report.summary).toContain('You added 3 records on 3 of 7 days.');
    await browser.post('/api/insights/reports');
    expect(await reportsOf(browser)).toHaveLength(1);
    expect(await reportsOf(await signup())).toEqual([]);
  });

  it('is written once by the schedule, for accounts with records', async () => {
    const [active, empty] = [await signup(), await signup()];
    await addWorkouts(active);
    // The schedule waits until Monday 06:00, so this test does too.
    const now = new Date();
    const waiting = now.getUTCDay() === 1 && now.getUTCHours() < 6;
    const service = context.app.get(InsightsService);
    for (let run = 0; run < 5; run++) await service.createDueReports();
    const reports = await reportsOf(active);
    expect(reports).toHaveLength(waiting ? 0 : 1);
    await service.createDueReports();
    expect(await reportsOf(active)).toEqual(reports);
    expect(await reportsOf(empty)).toEqual([]);
    const { items } = (await active.get('/api/notifications')).body.data as Notifications;
    expect(items.map(({ title }) => title)).toEqual(waiting ? [] : ['Your weekly report is ready']);
  });
});
