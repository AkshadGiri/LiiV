import { randomUUID } from 'node:crypto';
import type { Goal } from '@liiv/shared';
import { PrismaService } from '../../src/database/prisma.service';
import { createApp, type TestApp } from './create-app';

const PASSWORD = 'long enough password';

let context: TestApp;
let prisma: PrismaService;

beforeAll(async () => {
  context = await createApp();
  prisma = context.app.get(PrismaService);
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { endsWith: '@goals.test' } } });
  await context.close();
});

async function signup(timezone = 'UTC') {
  const browser = context.browser();
  const email = `${randomUUID()}@goals.test`;
  const res = await browser
    .post('/api/auth/signup')
    .send({ displayName: 'Ada', email, password: PASSWORD, timezone });
  expect(res.status).toBe(201);
  return { browser, email };
}

describe('Weekly goals (integration)', () => {
  it('computes progress across timezone Monday-Sunday week bounds and updates immediately on entry mutations', async () => {
    const { browser } = await signup('Pacific/Auckland');

    const created = await browser
      .post('/api/goals')
      .send({ category: 'READING', stat: 'pagesRead', target: 100 });
    expect(created.status).toBe(201);
    const goal = created.body.data as Goal;
    expect(goal.current).toBe(0);

    // Enforcing one goal per stat returns 409 Conflict.
    const dup = await browser
      .post('/api/goals')
      .send({ category: 'READING', stat: 'pagesRead', target: 200 });
    expect(dup.status).toBe(409);

    // Rejects non-additive metrics cleanly.
    const nonAdditive = await browser
      .post('/api/goals')
      .send({ category: 'SLEEP', stat: 'avgSleepMinutes', target: 480 });
    expect(nonAdditive.status).toBe(422);

    // Log a reading session inside the current week without a future end time.
    const startedIso = new Date(Date.now() - 60_000).toISOString();
    const added = await browser.post('/api/activities').send({
      type: 'READING_SESSION',
      bookTitle: 'Deep Work',
      author: 'Cal Newport',
      startedAt: startedIso,
      pagesRead: 42,
    });
    expect(added.status).toBe(201);

    const listAfterAdd = await browser.get('/api/goals');
    expect(listAfterAdd.status).toBe(200);
    expect(listAfterAdd.body.data[0].current).toBe(42);

    // An entry dated two weeks ago must fall outside the current week.
    const twoWeeksAgo = new Date(Date.now() - 14 * 86_400_000).toISOString();
    const oldAdded = await browser.post('/api/activities').send({
      type: 'READING_SESSION',
      bookTitle: 'Old Book',
      author: 'Author',
      startedAt: twoWeeksAgo,
      durationMinutes: 30,
      pagesRead: 99,
    });
    expect(oldAdded.status).toBe(201);
    const listAfterOld = await browser.get('/api/goals');
    expect(listAfterOld.body.data[0].current).toBe(42);

    // Deleting the current-week activity immediately reduces goal progress back to 0.
    const removed = await browser.delete(`/api/activities/${added.body.data.id}`);
    expect(removed.status).toBe(200);
    const listAfterDelete = await browser.get('/api/goals');
    expect(listAfterDelete.body.data[0].current).toBe(0);

    // Patch updates target.
    const patched = await browser.patch(`/api/goals/${goal.id}`).send({ target: 150 });
    expect(patched.status).toBe(200);
    expect(patched.body.data.target).toBe(150);
  });

  it('isolates goals across users, includes goals in JSON export, and cascades on account deletion', async () => {
    const { browser: owner, email: ownerEmail } = await signup('America/New_York');
    const { browser: stranger } = await signup('Europe/Berlin');

    const created = await owner
      .post('/api/goals')
      .send({ category: 'PRODUCTIVITY', stat: 'focusMinutes', target: 300 });
    expect(created.status).toBe(201);
    const goalId = created.body.data.id as string;

    const strangerList = await stranger.get('/api/goals');
    expect(strangerList.status).toBe(200);
    expect(strangerList.body.data).toEqual([]);

    const strangerPatch = await stranger.patch(`/api/goals/${goalId}`).send({ target: 10 });
    expect(strangerPatch.status).toBe(404);

    const strangerDelete = await stranger.delete(`/api/goals/${goalId}`);
    expect(strangerDelete.status).toBe(404);

    // JSON export includes goals without leaking userId.
    const exported = await owner.get('/api/account/export?format=json');
    expect(exported.status).toBe(200);
    const payload = JSON.parse(exported.text) as { goals: Array<Record<string, unknown>> };
    expect(payload.goals).toHaveLength(1);
    expect(payload.goals[0]).toMatchObject({ stat: 'focusMinutes', target: 300 });
    expect(payload.goals[0]).not.toHaveProperty('userId');

    // Deleting the owner account cascades and removes the goals rows.
    const deletedAccount = await owner
      .post('/api/account/delete')
      .send({ email: ownerEmail, password: PASSWORD });
    expect(deletedAccount.status).toBe(200);
    const remaining = await prisma.goal.findMany({ where: { id: goalId } });
    expect(remaining).toHaveLength(0);
  });
});
