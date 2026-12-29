import { randomUUID } from 'node:crypto';
import type { ActivityItem, BookProgress, ImportInfo, Overview } from '@liiv/shared';
import { PrismaService } from '../../src/database/prisma.service';
import { ImportsService } from '../../src/modules/imports/imports.service';
import { MaintenanceService } from '../../src/modules/maintenance/maintenance.service';
import { createApp, type TestApp } from './create-app';

let context: TestApp;
let prisma: PrismaService;

beforeAll(async () => {
  context = await createApp({ env: { RUN_WORKERS: true } });
  prisma = context.app.get(PrismaService);
});
afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { endsWith: '@import.test' } } });
  await context.close();
});

type Browser = ReturnType<TestApp['browser']>;

async function signup(): Promise<Browser> {
  const browser = context.browser();
  await browser.post('/api/auth/signup').send({
    displayName: 'Ada',
    email: `${randomUUID()}@import.test`,
    password: 'long enough password',
    timezone: 'Asia/Kolkata',
  });
  return browser;
}

const upload = (browser: Browser, content: string, kind = 'fitness') =>
  browser
    .post('/api/imports')
    .query({ kind, fileName: 'data.csv' })
    .set('content-type', 'text/csv')
    .send(content);

async function run(browser: Browser, content: string, kind?: string): Promise<ImportInfo> {
  const res = await upload(browser, content, kind);
  expect(res.status).toBe(202);
  for (let i = 0; i < 200; i++) {
    const list = (await browser.get('/api/imports')).body.data as ImportInfo[];
    const entry = list.find(({ id }) => id === res.body.data.id);
    if (entry && ['SUCCEEDED', 'FAILED'].includes(entry.status)) return entry;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('The import did not finish');
}

const HEADER = 'start,type,duration_minutes\n';
const activities = async (browser: Browser) =>
  (await browser.get('/api/activities')).body.data as ActivityItem[];

describe('CSV imports', () => {
  it('imports valid rows, reports the others and updates the dashboards', async () => {
    const browser = await signup();
    const result = await run(
      browser,
      `${HEADER}2026-03-10 00:30,run,30\n2026-03-11 08:00,walk,x\n2026-03-12 08:00,swim,45\n`,
    );
    expect(result).toMatchObject({ status: 'SUCCEEDED', imported: 2, invalid: 1, duplicates: 0 });
    expect(result.errors).toEqual([{ row: 3, message: 'duration_minutes: "x" is not a number' }]);
    const res = await browser
      .get('/api/analytics/overview')
      .query({ from: '2026-03-10', to: '2026-03-10' });
    expect((res.body.data as Overview).totalActivities.value).toBe(1);
    expect((await activities(browser))[0]?.source.id).toBe('csv');
    expect(await prisma.import.count({ where: { id: result.id, content: null } })).toBe(1);
  });

  it('skips records from an earlier import, and undoes only its own', async () => {
    const browser = await signup();
    const first = await run(browser, `${HEADER}2026-03-10 08:00,run,30\n`);
    const second = await run(
      browser,
      `${HEADER}2026-03-10 08:00,run,30\n2026-03-11 08:00,run,30\n`,
    );
    expect(second).toMatchObject({ imported: 1, duplicates: 1 });
    expect((await browser.delete(`/api/imports/${second.id}`)).status).toBe(200);
    expect((await activities(browser)).map(({ occurredAt }) => occurredAt)).toEqual([
      '2026-03-10T02:30:00.000Z',
    ]);
    const stranger = await signup();
    expect((await stranger.delete(`/api/imports/${first.id}`)).status).toBe(404);
  });

  it('builds reading progress, and removes the book with its import', async () => {
    const browser = await signup();
    const csv =
      'start,book,author,pages,total_pages,finished\n' +
      '2026-03-10 20:00,Emma,Jane Austen,20,50,no\n2026-03-11 20:00,Emma,Jane Austen,30,,yes\n';
    const { id } = await run(browser, csv, 'reading');
    const books = async () => (await browser.get('/api/books')).body.data as BookProgress[];
    expect(await books()).toMatchObject([{ pagesRead: 50, totalPages: 50, status: 'FINISHED' }]);
    await browser.delete(`/api/imports/${id}`);
    expect(await books()).toEqual([]);
  });

  it('fails clearly when the file cannot be read', async () => {
    const browser = await signup();
    expect(await run(browser, 'a,b\n1,2\n')).toMatchObject({
      status: 'FAILED',
      message: 'Missing columns: start, type, duration_minutes.',
    });
  });

  it('imports 5,000 rows', async () => {
    const browser = await signup();
    const rows = Array.from({ length: 5_000 }, (_, i) => {
      const at = new Date(Date.UTC(2024, 0, 1) + i * 3 * 3_600_000).toISOString();
      return `${at},run,30\n`;
    });
    expect(await run(browser, HEADER + rows.join(''))).toMatchObject({ imported: 5_000 });
  }, 20_000);

  it('rejects empty, binary, oversized and wrongly typed uploads', async () => {
    const browser = await signup();
    expect((await upload(browser, ' ')).status).toBe(422);
    expect((await upload(browser, 'a\0b')).status).toBe(422);
    const large = await upload(browser, 'x'.repeat(2 * 1024 * 1024 + 1));
    expect(large.status).toBe(413);
    expect(large.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    const json = await browser
      .post('/api/imports')
      .query({ kind: 'sleep', fileName: 'a.csv' })
      .send({});
    expect(json.status).toBe(422);
    const anonymous = await upload(context.browser(), HEADER);
    expect(anonymous.status).toBe(401);
  });
});

it('cleans up expired sessions and lost imports', async () => {
  const browser = await signup();
  const { id: userId } = (await browser.get('/api/account')).body.data;
  const past = new Date(Date.now() - 3_600_000);
  const lost = await prisma.import.create({
    data: { userId, kind: 'SLEEP', fileName: 'lost.csv', content: 'x', createdAt: past },
  });
  await prisma.session.updateMany({ where: { userId }, data: { expiresAt: past } });
  const maintenance = context.app.get(MaintenanceService);
  // Not syncDue(): it would also sync the connections of tests that run at the same time.
  await context.app.get(ImportsService).failLost();
  await maintenance.cleanUp();
  expect(await prisma.session.count({ where: { userId } })).toBe(0);
  expect(await prisma.import.findUniqueOrThrow({ where: { id: lost.id } })).toMatchObject({
    status: 'FAILED',
    content: null,
  });
});
