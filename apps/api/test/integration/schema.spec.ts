import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const sourceId = `test-${randomUUID()}`;
const userIds: string[] = [];

async function createUser() {
  const user = await prisma.user.create({ data: { email: `${randomUUID()}@example.test` } });
  userIds.push(user.id);
  return user;
}

const workout = (userId: string, externalId: string | null) => ({
  userId,
  sourceId,
  externalId,
  category: 'FITNESS' as const,
  type: 'WORKOUT' as const,
  title: 'Run',
  occurredAt: new Date('2026-01-01T08:00:00Z'),
});

beforeAll(async () => {
  await prisma.activitySource.create({ data: { id: sourceId, name: 'Test' } });
});
afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.activitySource.delete({ where: { id: sourceId } });
  await prisma.$disconnect();
});

describe('database constraints', () => {
  it('rejects a repeated external ID for one user but allows it across users', async () => {
    const [a, b] = [await createUser(), await createUser()];
    await prisma.activity.create({ data: workout(a.id, 'x1') });
    await expect(prisma.activity.create({ data: workout(a.id, 'x1') })).rejects.toMatchObject({
      code: 'P2002',
    });
    await prisma.activity.create({ data: workout(b.id, 'x1') });
  });

  it('allows many manual records without an external ID', async () => {
    const { id } = await createUser();
    await prisma.activity.createMany({ data: [workout(id, null), workout(id, null)] });
    expect(await prisma.activity.count({ where: { userId: id } })).toBe(2);
  });

  it('removes activities and details with the user, but keeps an anonymous audit trail', async () => {
    const { id } = await createUser();
    const activity = await prisma.activity.create({
      data: { ...workout(id, null), fitness: { create: { workoutType: 'run' } } },
    });
    const log = await prisma.auditLog.create({ data: { userId: id, action: 'test' } });
    await prisma.user.delete({ where: { id } });
    expect(await prisma.fitnessActivity.count({ where: { activityId: activity.id } })).toBe(0);
    expect(await prisma.auditLog.findUnique({ where: { id: log.id } })).toMatchObject({
      userId: null,
    });
    await prisma.auditLog.delete({ where: { id: log.id } });
  });

  it.each([
    ['an unnormalized email', () => prisma.user.create({ data: { email: 'Mixed@Example.test' } })],
    [
      'a negative duration',
      async () => {
        const { id } = await createUser();
        return prisma.activity.create({ data: { ...workout(id, null), durationMinutes: -1 } });
      },
    ],
    [
      'an out-of-range sleep quality',
      async () => {
        const { id } = await createUser();
        return prisma.activity.create({
          data: { ...workout(id, null), sleep: { create: { quality: 6 } } },
        });
      },
    ],
  ])('rejects %s', async (_name, attempt) => {
    await expect(attempt()).rejects.toThrow(/check constraint|violates/i);
  });
});
