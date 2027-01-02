import { ADDITIVE_GOAL_STATS, createGoalSchema, currentWeek, localDate } from '@liiv/shared';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { GoalsService } from '../../src/modules/goals/goals.service';

describe('weekly goals unit tests', () => {
  it('computes Monday-to-Sunday bounds across non-UTC timezones', () => {
    // 2027-01-03T12:00:00Z is Sunday in UTC and San Francisco, but Monday 2027-01-04 in Auckland (+13).
    const instant = new Date('2027-01-03T12:00:00.000Z');
    const laDate = localDate(instant, 'America/Los_Angeles');
    const aucklandDate = localDate(instant, 'Pacific/Auckland');

    expect(laDate).toBe('2027-01-03');
    expect(currentWeek(laDate)).toEqual({ from: '2026-12-28', to: '2027-01-03' });

    expect(aucklandDate).toBe('2027-01-04');
    expect(currentWeek(aucklandDate)).toEqual({ from: '2027-01-04', to: '2027-01-10' });
  });

  it('offers only additive stats and rejects non-additive metrics in schema validation', () => {
    expect(ADDITIVE_GOAL_STATS.SLEEP).toEqual([]);
    expect(ADDITIVE_GOAL_STATS.CODING).not.toContain('activeDays');

    const badSleep = createGoalSchema.safeParse({
      category: 'SLEEP',
      stat: 'pagesRead',
      target: 50,
    });
    expect(badSleep.success).toBe(false);

    const badStat = createGoalSchema.safeParse({
      category: 'CODING',
      stat: 'avgSleepMinutes',
      target: 480,
    });
    expect(badStat.success).toBe(false);

    const valid = createGoalSchema.safeParse({
      category: 'READING',
      stat: 'pagesRead',
      target: 100,
    });
    expect(valid.success).toBe(true);
  });

  it('enforces uniqueness, ownership guards, and computes weekly progress from AnalyticsRepository', async () => {
    const findUnique = jest.fn();
    const create = jest.fn();
    const findMany = jest.fn();
    const updateMany = jest.fn();
    const deleteMany = jest.fn();
    const prisma = {
      goal: { findUnique, create, findMany, updateMany, deleteMany, findFirst: jest.fn() },
      userPreference: { findUnique: jest.fn().mockResolvedValue({ timezone: 'Asia/Tokyo' }) },
    };
    const stats = jest
      .fn()
      .mockResolvedValue({ pagesRead: 75, readingMinutes: 90, readingSessions: 2 });
    const service = new GoalsService(prisma as never, { stats } as never);

    findMany.mockResolvedValue([
      {
        id: 'goal-1',
        userId: 'user-1',
        category: 'READING',
        stat: 'pagesRead',
        target: 100,
        createdAt: new Date('2026-12-28T00:00:00Z'),
        updatedAt: new Date('2026-12-28T00:00:00Z'),
      },
    ]);

    const list = await service.list('user-1', new Date('2026-12-30T16:00:00Z'));
    expect(stats).toHaveBeenCalledWith('user-1', 'Asia/Tokyo', 'READING', {
      from: '2026-12-28',
      to: '2027-01-03',
    });
    expect(list[0]).toMatchObject({
      category: 'READING',
      stat: 'pagesRead',
      target: 100,
      current: 75,
      weekStart: '2026-12-28',
      weekEnd: '2027-01-03',
    });

    findUnique.mockResolvedValueOnce({ id: 'goal-1' });
    await expect(
      service.create('user-1', { category: 'READING', stat: 'pagesRead', target: 120 }),
    ).rejects.toBeInstanceOf(ConflictException);

    updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.update('user-2', 'goal-1', { target: 200 })).rejects.toBeInstanceOf(
      NotFoundException,
    );

    deleteMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.remove('user-2', 'goal-1')).rejects.toBeInstanceOf(NotFoundException);
  });
});
