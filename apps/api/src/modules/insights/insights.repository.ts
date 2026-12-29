import { Injectable } from '@nestjs/common';
import type { ActivityCategory, DateRange, InsightSource } from '@liiv/shared';
import { PrismaService } from '../../database/prisma.service';
import type { DayValues, Metric } from './findings';

@Injectable()
export class InsightsRepository {
  constructor(private readonly prisma: PrismaService) {}

  sources(
    userId: string,
    categories: ActivityCategory[],
    { from, to }: DateRange,
  ): Promise<InsightSource[]> {
    return this.prisma.$queryRaw<InsightSource[]>`
      SELECT a.category::text AS category, s.name, count(*)::float8 AS records
      FROM activities a
      JOIN activity_sources s ON s.id = a.source_id
      JOIN user_preferences p ON p.user_id = a.user_id
      WHERE a.user_id = ${userId}::uuid AND a.category::text = ANY(${categories}::text[])
        AND a.occurred_at >= (${from}::date::timestamp AT TIME ZONE p.timezone)
        AND a.occurred_at < ((${to}::date + 1)::timestamp AT TIME ZONE p.timezone)
      GROUP BY 1, 2 ORDER BY 1, 3 DESC, 2`;
  }

  /** One entry per day with records. Zero means that the metric was not recorded, so it is left out. */
  async days(
    userId: string,
    categories: ActivityCategory[],
    { from, to }: DateRange,
  ): Promise<DayValues[]> {
    const rows = await this.prisma.$queryRaw<{ date: string; metric: Metric; value: number }[]>`
      SELECT day::text AS date,
             CASE category WHEN 'CODING' THEN 'commits' WHEN 'FITNESS' THEN 'workouts'
               WHEN 'SLEEP' THEN 'sleep' WHEN 'READING' THEN 'pages' ELSE 'tasks' END AS metric,
             (CASE WHEN category IN ('FITNESS', 'SLEEP') THEN minutes ELSE quantity END)::float8
               AS value
      FROM daily_metrics
      WHERE user_id = ${userId}::uuid AND category::text = ANY(${categories}::text[])
        AND day BETWEEN ${from}::date AND ${to}::date
      UNION ALL
      SELECT (a.occurred_at AT TIME ZONE p.timezone)::date::text, 'focus',
             sum(a.duration_minutes)::float8
      FROM activities a JOIN user_preferences p ON p.user_id = a.user_id
      WHERE a.user_id = ${userId}::uuid AND a.type = 'FOCUS_SESSION'
        AND 'PRODUCTIVITY' = ANY(${categories}::text[])
        AND a.occurred_at >= (${from}::date::timestamp AT TIME ZONE p.timezone)
        AND a.occurred_at < ((${to}::date + 1)::timestamp AT TIME ZONE p.timezone)
      GROUP BY 1
      ORDER BY 1`;
    const days = new Map<string, DayValues>();
    for (const { date, metric, value } of rows) {
      const day = days.get(date) ?? { date, values: {} };
      days.set(date, day);
      if (value > 0) day.values[metric] = value;
    }
    return [...days.values()];
  }

  /**
   * Accounts with records in their last full week but no report for it. Waits until Monday 06:00, so
   * that connected accounts have synced the whole week.
   */
  async usersWithoutReport(limit: number): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT u.id FROM users u JOIN user_preferences p ON p.user_id = u.id
      CROSS JOIN LATERAL (
        SELECT date_trunc('week', (now() AT TIME ZONE p.timezone) - interval '6 hours')::date - 7
          AS start
      ) week
      WHERE NOT u.is_demo
        AND week.start = date_trunc('week', now() AT TIME ZONE p.timezone)::date - 7
        AND EXISTS (SELECT 1 FROM daily_metrics m WHERE m.user_id = u.id
                    AND m.day BETWEEN week.start AND week.start + 6)
        AND NOT EXISTS (SELECT 1 FROM insight_reports r WHERE r.user_id = u.id
                        AND r.week_start = week.start)
      ORDER BY u.id LIMIT ${limit}`;
    return rows.map(({ id }) => id);
  }
}
