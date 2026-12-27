import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

type Tx = Prisma.TransactionClient;

/**
 * Maintains `daily_metrics`. Callers take the lock first, change activities, then rebuild, all in
 * one transaction, so totals always match the records they summarize.
 */
@Injectable()
export class RollupService {
  /** Serializes writers for one user until the transaction ends. */
  async lock(tx: Tx, userId: string): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))`;
  }

  /** Recomputes the local days that contain the given instants. */
  async rebuildDaysOf(tx: Tx, userId: string, instants: Date[]): Promise<void> {
    if (instants.length === 0) return;
    const days = await tx.$queryRaw<{ day: string }[]>`
      SELECT DISTINCT (instant AT TIME ZONE p.timezone)::date::text AS day
      FROM unnest(${instants}::timestamptz[]) AS instant
      CROSS JOIN user_preferences p WHERE p.user_id = ${userId}::uuid
      ORDER BY day`;
    await this.rebuild(
      tx,
      userId,
      days.map(({ day }) => day),
    );
  }

  async rebuildAll(tx: Tx, userId: string): Promise<void> {
    await this.rebuild(tx, userId, null);
  }

  private async rebuild(tx: Tx, userId: string, days: string[] | null): Promise<void> {
    const metricDays = days ? Prisma.sql`AND day = ANY(${days}::text[]::date[])` : Prisma.empty;
    // The first two conditions let Postgres use the (user_id, occurred_at) index. They are a day
    // wider than needed because no timezone is more than 14 hours from UTC.
    const activityDays = days
      ? Prisma.sql`
          AND a.occurred_at >= ${days[0]}::date - 1
          AND a.occurred_at < ${days.at(-1)}::date + 2
          AND (a.occurred_at AT TIME ZONE p.timezone)::date = ANY(${days}::text[]::date[])`
      : Prisma.empty;
    await tx.$executeRaw`
      DELETE FROM daily_metrics WHERE user_id = ${userId}::uuid ${metricDays}`;
    await tx.$executeRaw`
      INSERT INTO daily_metrics (user_id, day, category, count, minutes, quantity)
      SELECT a.user_id, (a.occurred_at AT TIME ZONE p.timezone)::date, a.category,
             count(*), coalesce(sum(a.duration_minutes), 0),
             coalesce(sum(CASE a.category
               WHEN 'CODING' THEN (a.type = 'COMMIT')::int
               WHEN 'FITNESS' THEN f.distance_meters
               WHEN 'SLEEP' THEN s.quality
               WHEN 'READING' THEN r.pages_read
               WHEN 'PRODUCTIVITY' THEN (a.type = 'TASK_COMPLETED')::int
             END), 0)
      FROM activities a
      JOIN user_preferences p ON p.user_id = a.user_id
      LEFT JOIN fitness_activities f ON f.activity_id = a.id
      LEFT JOIN sleep_records s ON s.activity_id = a.id
      LEFT JOIN reading_sessions r ON r.activity_id = a.id
      WHERE a.user_id = ${userId}::uuid ${activityDays}
      GROUP BY 1, 2, 3`;
  }
}
