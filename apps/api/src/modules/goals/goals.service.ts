import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  type ActivityCategory,
  type CreateGoalInput,
  currentWeek,
  type Goal,
  type GoalStatKey,
  localDate,
  type UpdateGoalInput,
} from '@liiv/shared';
import type { Goal as GoalRow } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { AnalyticsRepository, type StatValues } from '../analytics/analytics.repository';

@Injectable()
export class GoalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly analytics: AnalyticsRepository,
  ) {}

  async list(userId: string, now = new Date()): Promise<Goal[]> {
    const rows = await this.prisma.goal.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });
    if (rows.length === 0) return [];
    return this.enrichWithProgress(userId, rows, now);
  }

  async create(userId: string, input: CreateGoalInput, now = new Date()): Promise<Goal> {
    const existing = await this.prisma.goal.findUnique({
      where: { userId_stat: { userId, stat: input.stat } },
    });
    if (existing) {
      throw new ConflictException('You already have a weekly goal for this metric.');
    }
    try {
      const created = await this.prisma.goal.create({
        data: {
          userId,
          category: input.category,
          stat: input.stat,
          target: input.target,
        },
      });
      const [goal] = await this.enrichWithProgress(userId, [created], now);
      return goal!;
    } catch (error) {
      if ((error as { code?: string })?.code === 'P2002') {
        throw new ConflictException('You already have a weekly goal for this metric.');
      }
      throw error;
    }
  }

  async update(
    userId: string,
    id: string,
    { target }: UpdateGoalInput,
    now = new Date(),
  ): Promise<Goal> {
    const { count } = await this.prisma.goal.updateMany({
      where: { id, userId },
      data: { target },
    });
    if (count === 0) throw new NotFoundException('Goal not found.');
    const row = await this.prisma.goal.findFirst({ where: { id, userId } });
    if (!row) throw new NotFoundException('Goal not found.');
    const [goal] = await this.enrichWithProgress(userId, [row], now);
    return goal!;
  }

  async remove(userId: string, id: string): Promise<void> {
    const { count } = await this.prisma.goal.deleteMany({ where: { id, userId } });
    if (count === 0) throw new NotFoundException('Goal not found.');
  }

  private async enrichWithProgress(userId: string, rows: GoalRow[], now: Date): Promise<Goal[]> {
    const timezone = await this.timezoneOf(userId);
    const week = currentWeek(localDate(now, timezone));
    const categories = [...new Set(rows.map((row) => row.category))];
    const entries = await Promise.all(
      categories.map(
        async (category) =>
          [category, await this.analytics.stats(userId, timezone, category, week)] as const,
      ),
    );
    const statsByCategory = new Map<ActivityCategory, StatValues>(entries);

    return rows.map((row) => {
      const category = row.category;
      const stat = row.stat as GoalStatKey;
      const current = Number(statsByCategory.get(category)?.[stat] ?? 0);
      return {
        id: row.id,
        category,
        stat,
        target: row.target,
        current,
        weekStart: week.from,
        weekEnd: week.to,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      };
    });
  }

  private async timezoneOf(userId: string): Promise<string> {
    const preference = await this.prisma.userPreference.findUnique({ where: { userId } });
    return preference?.timezone ?? 'UTC';
  }
}
