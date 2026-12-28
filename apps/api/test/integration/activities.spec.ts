import { randomUUID } from 'node:crypto';
import type { ActivityItem, CategoryAnalytics, Overview, Stat } from '@liiv/shared';
import { PrismaService } from '../../src/database/prisma.service';
import { createApp, type TestApp } from './create-app';

let context: TestApp;
let prisma: PrismaService;
/** Test files run in parallel, so each one deletes only the demo users it created. */
const demoIds: string[] = [];

beforeAll(async () => {
  context = await createApp();
  prisma = context.app.get(PrismaService);
});
afterAll(async () => {
  await prisma.user.deleteMany({
    where: { OR: [{ email: { endsWith: '@activity.test' } }, { id: { in: demoIds } }] },
  });
  await context.close();
});

type Browser = ReturnType<TestApp['browser']>;

async function signup(timezone = 'UTC'): Promise<Browser> {
  const browser = context.browser();
  const res = await browser.post('/api/auth/signup').send({
    displayName: 'Ada',
    email: `${randomUUID()}@activity.test`,
    password: 'long enough password',
    timezone,
  });
  expect(res.status).toBe(201);
  return browser;
}

async function add(browser: Browser, body: object): Promise<ActivityItem> {
  const res = await browser.post('/api/activities').send(body);
  expect(res.body.error).toBeUndefined();
  return res.body.data as ActivityItem;
}

const workout = (startedAt: string, extra: object = {}) => ({
  type: 'WORKOUT',
  workoutType: 'run',
  startedAt,
  durationMinutes: 30,
  ...extra,
});

async function category(browser: Browser, name: string, query: object) {
  const res = await browser.get(`/api/analytics/categories/${name}`).query(query);
  expect(res.status).toBe(200);
  return res.body.data as CategoryAnalytics;
}

async function overview(browser: Browser, from: string, to: string) {
  const res = await browser.get('/api/analytics/overview').query({ from, to });
  expect(res.status).toBe(200);
  return res.body.data as Overview;
}

const stat = (stats: Stat[], key: string) => stats.find((entry) => entry.key === key);

describe('manual entries', () => {
  it('stores each type with its details', async () => {
    const browser = await signup();
    const at = '2026-03-10T08:00:00Z';
    const run = await add(browser, workout(at, { distanceMeters: 5000, calories: 300 }));
    expect(run).toMatchObject({
      category: 'FITNESS',
      title: 'Run',
      endedAt: '2026-03-10T08:30:00.000Z',
      source: { id: 'manual', isSimulated: false },
      details: { workoutType: 'run', distanceMeters: 5000, calories: 300 },
    });
    const sleep = await add(browser, {
      type: 'SLEEP',
      startedAt: '2026-03-09T22:00:00Z',
      durationMinutes: 480,
      quality: 4,
    });
    expect(sleep.occurredAt).toBe('2026-03-10T06:00:00.000Z');
    const focus = await add(browser, {
      type: 'FOCUS_SESSION',
      startedAt: at,
      durationMinutes: 50,
      title: 'Write',
      project: 'Thesis',
    });
    expect(focus.details).toMatchObject({ project: 'Thesis' });
    const task = await add(browser, { type: 'TASK_COMPLETED', startedAt: at, title: 'Ship it' });
    expect(task).toMatchObject({ category: 'PRODUCTIVITY', durationMinutes: null });
  });

  it('tracks progress in one book across sessions', async () => {
    const browser = await signup();
    const session = { type: 'READING_SESSION', bookTitle: 'Emma', author: 'Jane Austen' };
    await add(browser, {
      ...session,
      startedAt: '2026-03-01T20:00:00Z',
      pagesRead: 30,
      totalPages: 50,
    });
    await add(browser, {
      ...session,
      startedAt: '2026-03-02T20:00:00Z',
      pagesRead: 20,
      finished: true,
    });
    const books = await browser.get('/api/books');
    expect(books.body.data).toEqual([
      {
        id: expect.any(String),
        title: 'Emma',
        author: 'Jane Austen',
        status: 'FINISHED',
        totalPages: 50,
        pagesRead: 50,
        lastReadAt: '2026-03-02T20:00:00Z',
      },
    ]);
  });

  it.each([
    ['a future entry', workout(new Date(Date.now() + 86_400_000).toISOString())],
    ['an entry that would end in the future', workout(new Date().toISOString())],
    ['a time without an offset', workout('2026-03-10T08:00:00')],
    ['an integration-only type', { type: 'COMMIT', startedAt: '2026-03-10T08:00:00Z' }],
    ['a negative distance', workout('2026-03-10T08:00:00Z', { distanceMeters: -1 })],
  ])('rejects %s', async (_name, body) => {
    const browser = await signup();
    expect((await browser.post('/api/activities').send(body)).status).toBe(422);
  });

  it("never exposes or deletes another user's record", async () => {
    const [alice, bob] = [await signup(), await signup()];
    const { id } = await add(alice, workout('2026-03-10T08:00:00Z'));
    expect((await bob.get(`/api/activities/${id}`)).status).toBe(404);
    expect((await bob.delete(`/api/activities/${id}`)).status).toBe(404);
    expect((await bob.get('/api/activities')).body.data).toEqual([]);
    expect((await overview(bob, '2026-03-10', '2026-03-10')).totalActivities.value).toBe(0);
    expect((await alice.get(`/api/activities/${id}`)).status).toBe(200);
  });
});

describe('timeline', () => {
  it('pages without gaps or repeats, even when times are equal', async () => {
    const browser = await signup();
    for (let i = 0; i < 7; i++) await add(browser, workout('2026-03-10T08:00:00Z'));
    const seen: string[] = [];
    for (const page of [1, 2, 3]) {
      const res = await browser.get('/api/activities').query({ page, pageSize: 3 });
      expect(res.body.meta.pagination).toEqual({ page, pageSize: 3, total: 7 });
      seen.push(...(res.body.data as ActivityItem[]).map(({ id }) => id));
    }
    expect(new Set(seen).size).toBe(7);
  });

  it('combines filters and treats dates as local days', async () => {
    const browser = await signup('Asia/Kolkata');
    await add(browser, workout('2026-03-09T19:00:00Z')); // 10 March, 00:30 in India
    await add(browser, workout('2026-03-10T19:00:00Z')); // 11 March, 00:30
    await add(browser, {
      type: 'TASK_COMPLETED',
      startedAt: '2026-03-10T08:00:00Z',
      title: 'Plan 100% run',
    });
    const titles = async (query: object) => {
      const res = await browser.get('/api/activities').query(query);
      expect(res.status).toBe(200);
      return (res.body.data as ActivityItem[]).map(({ title }) => title);
    };
    const day = { from: '2026-03-10', to: '2026-03-10' };
    expect(await titles({ ...day, sort: 'oldest' })).toEqual(['Run', 'Plan 100% run']);
    expect(await titles({ ...day, category: 'FITNESS' })).toEqual(['Run']);
    expect(await titles({ category: ['FITNESS', 'PRODUCTIVITY'], search: 'RUN' })).toHaveLength(3);
    expect(await titles({ search: '100%' })).toEqual(['Plan 100% run']);
    expect((await browser.get('/api/activities').query({ pageSize: 101 })).status).toBe(422);
    const reversed = { from: '2026-03-11', to: '2026-03-10' };
    expect((await browser.get('/api/activities').query(reversed)).status).toBe(422);
  });
});

describe('analytics', () => {
  it('computes statistics and compares with the previous period', async () => {
    const browser = await signup();
    await add(browser, workout('2026-03-03T08:00:00Z', { distanceMeters: 4000 }));
    await add(browser, workout('2026-03-10T08:00:00Z', { distanceMeters: 5000 }));
    await add(browser, workout('2026-03-12T08:00:00Z', { durationMinutes: 60 }));
    const data = await category(browser, 'FITNESS', { from: '2026-03-08', to: '2026-03-14' });
    expect(data.previousRange).toEqual({ from: '2026-03-01', to: '2026-03-07' });
    expect(stat(data.stats, 'activeMinutes')).toMatchObject({ value: 90, previous: 30 });
    expect(stat(data.stats, 'distanceMeters')).toMatchObject({ value: 5000, previous: 4000 });
    // No calories were recorded, which is not the same as burning zero.
    expect(stat(data.stats, 'calories')).toMatchObject({ value: null, previous: null });
    expect(data.series).toHaveLength(7);
    expect(data.series[2]).toMatchObject({ start: '2026-03-10', minutes: 30, quantity: 5000 });
    expect(data.series[3]).toMatchObject({ start: '2026-03-11', count: 0, activeDays: 0 });
    expect(data.breakdown).toEqual([{ label: 'run', value: 90 }]);
  });

  it('groups by Monday-based week and by month without counting outside the range', async () => {
    const browser = await signup();
    await add(browser, workout('2026-03-02T08:00:00Z')); // Monday, just before the range
    await add(browser, workout('2026-03-04T08:00:00Z'));
    await add(browser, workout('2026-04-01T08:00:00Z'));
    const range = { from: '2026-03-03', to: '2026-04-02' };
    const weeks = await category(browser, 'FITNESS', { ...range, granularity: 'week' });
    expect(weeks.series.map(({ start, count }) => [start, count])).toEqual([
      ['2026-03-02', 1],
      ['2026-03-09', 0],
      ['2026-03-16', 0],
      ['2026-03-23', 0],
      ['2026-03-30', 1],
    ]);
    const months = await category(browser, 'FITNESS', { ...range, granularity: 'month' });
    expect(months.series.map(({ start, count }) => [start, count])).toEqual([
      ['2026-03-01', 1],
      ['2026-04-01', 1],
    ]);
  });

  it('averages sleep per night and reports null without records', async () => {
    const browser = await signup();
    for (const [day, durationMinutes] of [
      ['01', 420],
      ['02', 480],
    ] as const) {
      await add(browser, {
        type: 'SLEEP',
        startedAt: `2026-03-${day}T22:00:00Z`,
        durationMinutes,
      });
    }
    const data = await category(browser, 'SLEEP', { from: '2026-03-01', to: '2026-03-07' });
    expect(stat(data.stats, 'avgSleepMinutes')).toEqual({
      key: 'avgSleepMinutes',
      value: 450,
      previous: null,
    });
    expect(stat(data.stats, 'nights')?.value).toBe(2);
    expect(data.breakdown.map(({ label }) => label)).toEqual(['Monday', 'Tuesday']);
  });

  it('shows new and deleted entries immediately despite caching', async () => {
    const browser = await signup();
    const total = async () =>
      (await overview(browser, '2026-03-10', '2026-03-12')).totalActivities.value;
    expect(await total()).toBe(0);
    const { id } = await add(browser, workout('2026-03-10T08:00:00Z'));
    expect(await total()).toBe(1);
    expect((await browser.delete(`/api/activities/${id}`)).status).toBe(200);
    expect(await total()).toBe(0);
  });

  it('moves records to other days when the timezone changes', async () => {
    const browser = await signup('UTC');
    await add(browser, workout('2026-03-10T20:00:00Z'));
    const active = async () =>
      (await overview(browser, '2026-03-09', '2026-03-12')).daily
        .filter(({ counts }) => counts.FITNESS)
        .map(({ date }) => date);
    expect(await active()).toEqual(['2026-03-10']);
    await browser.patch('/api/account').send({ timezone: 'Asia/Tokyo' });
    expect(await active()).toEqual(['2026-03-11']);
  });

  it('keeps totals exact under concurrent writes', async () => {
    const browser = await signup();
    await Promise.all(
      Array.from({ length: 12 }, () => add(browser, workout('2026-03-10T08:00:00Z'))),
    );
    expect((await overview(browser, '2026-03-10', '2026-03-10')).totalActivities.value).toBe(12);
  });

  it('rejects ranges that are reversed, too long or not dates', async () => {
    const browser = await signup();
    for (const [from, to] of [
      ['2026-03-02', '2026-03-01'],
      ['2024-01-01', '2026-01-01'],
      ['2026-02-30', '2026-03-01'],
    ]) {
      const res = await browser.get('/api/analytics/overview').query({ from, to });
      expect(res.status).toBe(422);
    }
  });
});

describe('demo mode', () => {
  it('opens a private, simulated workspace whose totals match its records', async () => {
    const browser = context.browser();
    const res = await browser.post('/api/demo').send({ timezone: 'America/New_York' });
    expect(res.status).toBe(201);
    const account = (await browser.get('/api/account')).body.data;
    demoIds.push(account.id);
    expect(account.demoExpiresAt).toEqual(expect.any(String));

    const [mismatch] = await prisma.$queryRaw<{ rows: bigint }[]>`
      SELECT count(*) AS rows FROM (
        SELECT (occurred_at AT TIME ZONE 'America/New_York')::date AS day, category,
               count(*) AS n, coalesce(sum(duration_minutes), 0) AS minutes
        FROM activities WHERE user_id = ${account.id}::uuid GROUP BY 1, 2
      ) a FULL JOIN (SELECT * FROM daily_metrics WHERE user_id = ${account.id}::uuid) m
        USING (day, category)
      WHERE a.n IS DISTINCT FROM m.count OR a.minutes IS DISTINCT FROM m.minutes`;
    expect(Number(mismatch?.rows)).toBe(0);

    const list = await browser.get('/api/activities');
    const items = list.body.data as ActivityItem[];
    expect(items.every(({ source }) => source.isSimulated)).toBe(true);
    expect((await browser.delete(`/api/activities/${items[0]?.id}`)).status).toBe(403);
  });

  it('deletes expired workspaces but never real accounts', async () => {
    const owner = await signup();
    const visitor = context.browser();
    await visitor.post('/api/demo').send({});
    const { id } = (await visitor.get('/api/account')).body.data;
    await prisma.user.update({
      where: { id },
      data: { demoExpiresAt: new Date(Date.now() - 1000) },
    });
    expect((await visitor.get('/api/account')).status).toBe(401);
    const next = context.browser();
    await next.post('/api/demo').send({});
    demoIds.push((await next.get('/api/account')).body.data.id);
    expect(await prisma.user.count({ where: { id } })).toBe(0);
    expect((await owner.get('/api/account')).status).toBe(200);
  });
});
