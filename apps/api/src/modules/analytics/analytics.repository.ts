import { Injectable } from '@nestjs/common';
import type {
  ActivityCategory,
  Bucket,
  CategoryAnalytics,
  DateRange,
  Granularity,
  StatKey,
} from '@liiv/shared';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';

export type StatValues = Partial<Record<StatKey, number | null>>;

interface Totals {
  category: ActivityCategory;
  count: number;
  minutes: number;
  quantity: number;
  activeDays: number;
}

const BREAKDOWN_LIMIT = 8;

/** Start and end instants of an inclusive range of local days. */
const inRange = (userId: string, timezone: string, { from, to }: DateRange) => Prisma.sql`
  a.user_id = ${userId}::uuid
  AND a.occurred_at >= (${from}::date::timestamp AT TIME ZONE ${timezone})
  AND a.occurred_at < ((${to}::date + 1)::timestamp AT TIME ZONE ${timezone})`;

/** All SQL aggregation. Sums are cast to float8 because bigint does not serialize to JSON. */
@Injectable()
export class AnalyticsRepository {
  constructor(private readonly prisma: PrismaService) {}

  totals(userId: string, { from, to }: DateRange): Promise<Totals[]> {
    return this.prisma.$queryRaw<Totals[]>`
      SELECT category::text AS category, sum(count)::float8 AS count,
             sum(minutes)::float8 AS minutes, sum(quantity)::float8 AS quantity,
             count(*)::float8 AS "activeDays"
      FROM daily_metrics
      WHERE user_id = ${userId}::uuid AND day BETWEEN ${from}::date AND ${to}::date
      GROUP BY category`;
  }

  dailyCounts(
    userId: string,
    { from, to }: DateRange,
  ): Promise<{ date: string; category: ActivityCategory; count: number }[]> {
    return this.prisma.$queryRaw`
      SELECT day::text AS date, category::text AS category, count
      FROM daily_metrics
      WHERE user_id = ${userId}::uuid AND day BETWEEN ${from}::date AND ${to}::date
      ORDER BY day`;
  }

  async activeDays(userId: string, { from, to }: DateRange): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<{ day: string }[]>`
      SELECT DISTINCT day::text AS day FROM daily_metrics
      WHERE user_id = ${userId}::uuid AND day BETWEEN ${from}::date AND ${to}::date
      ORDER BY day`;
    return rows.map(({ day }) => day);
  }

  /** One row per bucket, including empty ones. */
  series(
    userId: string,
    category: ActivityCategory,
    { from, to }: DateRange,
    granularity: Granularity,
  ): Promise<Bucket[]> {
    return this.prisma.$queryRaw<Bucket[]>`
      SELECT bucket::date::text AS start,
             coalesce(sum(m.count), 0)::float8 AS count,
             coalesce(sum(m.minutes), 0)::float8 AS minutes,
             coalesce(sum(m.quantity), 0)::float8 AS quantity,
             count(m.day)::float8 AS "activeDays"
      FROM generate_series(date_trunc(${granularity}, ${from}::date::timestamp),
                           ${to}::date::timestamp, ${`1 ${granularity}`}::interval) AS bucket
      LEFT JOIN daily_metrics m
        ON m.user_id = ${userId}::uuid AND m.category = ${category}::"ActivityCategory"
        AND m.day BETWEEN ${from}::date AND ${to}::date
        AND date_trunc(${granularity}, m.day::timestamp) = bucket
      GROUP BY bucket ORDER BY bucket`;
  }

  /** Counts and minutes per bucket and category. Empty buckets have one row without a category. */
  periods(
    userId: string,
    categories: ActivityCategory[],
    { from, to }: DateRange,
    granularity: Granularity,
  ): Promise<
    { start: string; category: ActivityCategory | null; count: number; minutes: number }[]
  > {
    return this.prisma.$queryRaw`
      SELECT bucket::date::text AS start, m.category::text AS category,
             coalesce(sum(m.count), 0)::float8 AS count,
             coalesce(sum(m.minutes), 0)::float8 AS minutes
      FROM generate_series(date_trunc(${granularity}, ${from}::date::timestamp),
                           ${to}::date::timestamp, ${`1 ${granularity}`}::interval) AS bucket
      LEFT JOIN daily_metrics m
        ON m.user_id = ${userId}::uuid AND m.category::text = ANY(${categories}::text[])
        AND m.day BETWEEN ${from}::date AND ${to}::date
        AND date_trunc(${granularity}, m.day::timestamp) = bucket
      GROUP BY bucket, m.category ORDER BY bucket`;
  }

  async stats(
    userId: string,
    timezone: string,
    category: ActivityCategory,
    range: DateRange,
  ): Promise<StatValues> {
    const where = Prisma.sql`${inRange(userId, timezone, range)}
      AND a.category = ${category}::"ActivityCategory"`;
    const [row] = await this.prisma.$queryRaw<StatValues[]>(STATS[category](where));
    return row ?? {};
  }

  breakdown(
    userId: string,
    timezone: string,
    category: ActivityCategory,
    range: DateRange,
  ): Promise<CategoryAnalytics['breakdown']> {
    const where = Prisma.sql`${inRange(userId, timezone, range)}
      AND a.category = ${category}::"ActivityCategory"`;
    return this.prisma.$queryRaw(BREAKDOWNS[category](where, timezone));
  }
}

const STATS: Record<ActivityCategory, (where: Prisma.Sql) => Prisma.Sql> = {
  CODING: (where) => Prisma.sql`
    SELECT count(*) FILTER (WHERE a.type = 'COMMIT')::float8 AS commits,
           count(*) FILTER (WHERE a.type = 'PULL_REQUEST')::float8 AS "pullRequests",
           sum(coalesce(d.additions, 0) + coalesce(d.deletions, 0))
             FILTER (WHERE d.additions IS NOT NULL OR d.deletions IS NOT NULL)::float8
             AS "linesChanged"
    FROM activities a LEFT JOIN coding_activities d ON d.activity_id = a.id WHERE ${where}`,
  FITNESS: (where) => Prisma.sql`
    SELECT count(*)::float8 AS workouts,
           coalesce(sum(a.duration_minutes), 0)::float8 AS "activeMinutes",
           sum(d.distance_meters)::float8 AS "distanceMeters", sum(d.calories)::float8 AS calories
    FROM activities a LEFT JOIN fitness_activities d ON d.activity_id = a.id WHERE ${where}`,
  SLEEP: (where) => Prisma.sql`
    SELECT avg(a.duration_minutes)::float8 AS "avgSleepMinutes",
           avg(d.quality)::float8 AS "avgSleepQuality"
    FROM activities a LEFT JOIN sleep_records d ON d.activity_id = a.id WHERE ${where}`,
  READING: (where) => Prisma.sql`
    SELECT coalesce(sum(d.pages_read), 0)::float8 AS "pagesRead",
           coalesce(sum(a.duration_minutes), 0)::float8 AS "readingMinutes",
           count(*)::float8 AS "readingSessions"
    FROM activities a LEFT JOIN reading_sessions d ON d.activity_id = a.id WHERE ${where}`,
  PRODUCTIVITY: (where) => Prisma.sql`
    SELECT coalesce(sum(a.duration_minutes) FILTER (WHERE a.type = 'FOCUS_SESSION'), 0)::float8
             AS "focusMinutes",
           count(*) FILTER (WHERE a.type = 'TASK_COMPLETED')::float8 AS "tasksCompleted",
           coalesce(sum(a.duration_minutes) FILTER (WHERE a.type = 'MEETING'), 0)::float8
             AS "meetingMinutes",
           coalesce(sum(a.duration_minutes) FILTER (WHERE a.type = 'LEARNING_SESSION'), 0)::float8
             AS "learningMinutes"
    FROM activities a WHERE ${where}`,
};

const BREAKDOWNS: Record<ActivityCategory, (where: Prisma.Sql, tz: string) => Prisma.Sql> = {
  /** Commits per repository. */
  CODING: (where) => Prisma.sql`
    SELECT d.repository AS label, count(*)::float8 AS value
    FROM activities a JOIN coding_activities d ON d.activity_id = a.id
    WHERE ${where} AND a.type = 'COMMIT'
    GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT ${BREAKDOWN_LIMIT}`,
  /** Minutes per workout type. */
  FITNESS: (where) => Prisma.sql`
    SELECT d.workout_type AS label, coalesce(sum(a.duration_minutes), 0)::float8 AS value
    FROM activities a JOIN fitness_activities d ON d.activity_id = a.id
    WHERE ${where} GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT ${BREAKDOWN_LIMIT}`,
  /** Average minutes per weekday, Monday first. */
  SLEEP: (where, tz) => Prisma.sql`
    SELECT to_char(a.occurred_at AT TIME ZONE ${tz}, 'FMDay') AS label,
           avg(a.duration_minutes)::float8 AS value
    FROM activities a WHERE ${where} AND a.duration_minutes IS NOT NULL
    GROUP BY 1 ORDER BY min(extract(isodow FROM a.occurred_at AT TIME ZONE ${tz}))`,
  /** Pages per book. */
  READING: (where) => Prisma.sql`
    SELECT coalesce(b.title, 'Unknown book') AS label, sum(d.pages_read)::float8 AS value
    FROM activities a JOIN reading_sessions d ON d.activity_id = a.id
    LEFT JOIN books b ON b.id = d.book_id
    WHERE ${where} GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT ${BREAKDOWN_LIMIT}`,
  /** Minutes per kind of work. */
  PRODUCTIVITY: (where) => Prisma.sql`
    SELECT a.type::text AS label, sum(a.duration_minutes)::float8 AS value
    FROM activities a WHERE ${where} AND a.duration_minutes IS NOT NULL
    GROUP BY 1 ORDER BY 2 DESC, 1`,
};
