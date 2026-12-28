import { Injectable } from '@nestjs/common';
import {
  ACTIVITY_CATEGORIES,
  type ActivityCategory,
  addDays,
  type CategoryAnalytics,
  type CategoryQuery,
  type DateRange,
  type Granularity,
  daysBetween,
  localDate,
  MAX_RANGE_DAYS,
  type Overview,
  type Period,
  type Stat,
  type StatKey,
} from '@liiv/shared';
import { PrismaService } from '../../database/prisma.service';
import { AnalyticsCache } from './analytics.cache';
import { AnalyticsRepository, type StatValues } from './analytics.repository';
import { currentStreak, longestStreak } from './streaks';

/** The order in which statistics are shown for each category. */
const CATEGORY_STATS: Record<ActivityCategory, StatKey[]> = {
  CODING: ['commits', 'activeDays', 'pullRequests', 'linesChanged'],
  FITNESS: ['activeMinutes', 'workouts', 'distanceMeters', 'calories'],
  SLEEP: ['avgSleepMinutes', 'avgSleepQuality', 'nights'],
  READING: ['pagesRead', 'readingMinutes', 'readingSessions', 'activeDays'],
  PRODUCTIVITY: ['focusMinutes', 'tasksCompleted', 'meetingMinutes', 'learningMinutes'],
};

/** The equally long period immediately before. */
export function previousRange({ from, to }: DateRange): DateRange {
  const length = daysBetween(from, to) + 1;
  return { from: addDays(from, -length), to: addDays(from, -1) };
}

const pair = (key: StatKey, current: StatValues, previous: StatValues): Stat => ({
  key,
  value: current[key] ?? null,
  previous: previous[key] ?? null,
});

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly repository: AnalyticsRepository,
    private readonly cache: AnalyticsCache,
  ) {}

  async overview(userId: string, { from, to }: DateRange): Promise<Overview> {
    const timezone = await this.timezoneOf(userId);
    const today = localDate(new Date(), timezone);
    return this.cache.remember(userId, ['overview', from, to, today], async () => {
      const range = { from, to };
      const before = previousRange(range);
      const [totals, previousTotals, counts, recentDays, highlights] = await Promise.all([
        this.repository.totals(userId, range),
        this.repository.totals(userId, before),
        this.repository.dailyCounts(userId, range),
        this.repository.activeDays(userId, { from: addDays(today, 1 - MAX_RANGE_DAYS), to: today }),
        Promise.all(
          ACTIVITY_CATEGORIES.map(async (category) => {
            const [current, previous] = await Promise.all(
              [range, before].map((r) => this.repository.stats(userId, timezone, category, r)),
            );
            return pair(CATEGORY_STATS[category][0]!, current!, previous!);
          }),
        ),
      ]);
      const activeDays = [...new Set(counts.map(({ date }) => date))];
      const sum = (rows: typeof totals) => rows.reduce((total, row) => total + row.count, 0);
      return {
        range,
        previousRange: before,
        totalActivities: { value: sum(totals), previous: sum(previousTotals) },
        consistency: {
          activeDays: activeDays.length,
          totalDays: daysBetween(from, to) + 1,
          currentStreak: currentStreak(recentDays, today),
          longestStreak: longestStreak(activeDays),
        },
        highlights,
        daily: fillDays(range, counts),
      };
    });
  }

  async category(
    userId: string,
    category: ActivityCategory,
    { from, to, granularity }: CategoryQuery,
  ): Promise<CategoryAnalytics> {
    const timezone = await this.timezoneOf(userId);
    return this.cache.remember(userId, [category, from, to, granularity], async () => {
      const range = { from, to };
      const before = previousRange(range);
      const [current, previous, series, breakdown] = await Promise.all([
        this.categoryStats(userId, timezone, category, range),
        this.categoryStats(userId, timezone, category, before),
        this.repository.series(userId, category, range, granularity),
        this.repository.breakdown(userId, timezone, category, range),
      ]);
      return {
        range,
        previousRange: before,
        category,
        granularity,
        stats: CATEGORY_STATS[category].map((key) => pair(key, current, previous)),
        series,
        breakdown,
      };
    });
  }

  /** Totals per day or week for the given categories, including empty periods. */
  async periods(
    userId: string,
    categories: ActivityCategory[],
    range: DateRange,
    granularity: Granularity,
  ): Promise<Period[]> {
    const parts = ['periods', categories, range.from, range.to, granularity];
    return this.cache.remember(userId, parts, async () => {
      const rows = await this.repository.periods(userId, categories, range, granularity);
      const periods = new Map<string, Period>();
      for (const { start, category, count, minutes } of rows) {
        const period = periods.get(start) ?? {
          start,
          total: 0,
          categories: Object.fromEntries(
            categories.map((name) => [name, { count: 0, minutes: 0 }]),
          ),
        };
        periods.set(start, period);
        if (!category) continue;
        period.total += count;
        period.categories[category] = { count, minutes };
      }
      return [...periods.values()];
    });
  }

  private async categoryStats(
    userId: string,
    timezone: string,
    category: ActivityCategory,
    range: DateRange,
  ): Promise<StatValues> {
    const [stats, totals] = await Promise.all([
      this.repository.stats(userId, timezone, category, range),
      this.repository.totals(userId, range),
    ]);
    const activeDays = totals.find((row) => row.category === category)?.activeDays ?? 0;
    return { ...stats, activeDays, nights: activeDays };
  }

  private async timezoneOf(userId: string): Promise<string> {
    const preference = await this.prisma.userPreference.findUniqueOrThrow({ where: { userId } });
    return preference.timezone;
  }
}

function fillDays(
  { from, to }: DateRange,
  rows: { date: string; category: ActivityCategory; count: number }[],
): Overview['daily'] {
  const byDay = new Map<string, Map<ActivityCategory, number>>();
  for (const { date, category, count } of rows) {
    const day = byDay.get(date) ?? new Map<ActivityCategory, number>();
    byDay.set(date, day.set(category, count));
  }
  return Array.from({ length: daysBetween(from, to) + 1 }, (_, index) => {
    const date = addDays(from, index);
    const counts = Object.fromEntries(
      ACTIVITY_CATEGORIES.map((category) => [category, byDay.get(date)?.get(category) ?? 0]),
    ) as Record<ActivityCategory, number>;
    return { date, counts };
  });
}
