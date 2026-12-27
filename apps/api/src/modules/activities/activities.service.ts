import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  type ActivityItem,
  type BookProgress,
  CATEGORY_BY_TYPE,
  type CreateActivityInput,
  type ListActivitiesQuery,
} from '@liiv/shared';
import type { Prisma } from '@prisma/client';
import { Page } from '../../common/response.interceptor';
import { PrismaService } from '../../database/prisma.service';
import { AnalyticsCache } from '../analytics/analytics.cache';
import { RollupService } from '../analytics/rollup.service';
import { ACTIVITY_INCLUDE, toActivityItem } from './activity.mapper';

const MANUAL_SOURCE = 'manual';

@Injectable()
export class ActivitiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rollups: RollupService,
    private readonly cache: AnalyticsCache,
  ) {}

  async list(userId: string, query: ListActivitiesQuery): Promise<Page<ActivityItem>> {
    const { page, pageSize, category, type, search, sort } = query;
    const direction = sort === 'newest' ? 'desc' : 'asc';
    const where: Prisma.ActivityWhereInput = {
      userId,
      category: category && { in: category },
      type: type && { in: type },
      title: search ? { contains: search, mode: 'insensitive' } : undefined,
      occurredAt: await this.instantsOf(userId, query.from, query.to),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.activity.findMany({
        where,
        include: ACTIVITY_INCLUDE,
        // The ID breaks ties, so no record repeats or goes missing between pages.
        orderBy: [{ occurredAt: direction }, { id: direction }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.activity.count({ where }),
    ]);
    return new Page(rows.map(toActivityItem), { page, pageSize, total });
  }

  async get(userId: string, id: string): Promise<ActivityItem> {
    const row = await this.prisma.activity.findFirst({
      where: { id, userId },
      include: ACTIVITY_INCLUDE,
    });
    if (!row) throw new NotFoundException('Activity not found.');
    return toActivityItem(row);
  }

  async create(userId: string, input: CreateActivityInput): Promise<ActivityItem> {
    const id = await this.prisma.$transaction(async (tx) => {
      await this.rollups.lock(tx, userId);
      const bookId =
        input.type === 'READING_SESSION' ? await this.upsertBook(tx, userId, input) : undefined;
      const activity = await tx.activity.create({ data: toRow(userId, input, bookId) });
      await this.rollups.rebuildDaysOf(tx, userId, [activity.occurredAt]);
      return activity.id;
    });
    await this.cache.invalidate(userId);
    return this.get(userId, id);
  }

  /** Imported records would return with the next sync, so only manual ones can be deleted. */
  async delete(userId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.rollups.lock(tx, userId);
      const activity = await tx.activity.findFirst({ where: { id, userId } });
      if (!activity) throw new NotFoundException('Activity not found.');
      if (activity.sourceId !== MANUAL_SOURCE) {
        throw new ForbiddenException('Only manual entries can be deleted.');
      }
      await tx.activity.delete({ where: { id } });
      await this.rollups.rebuildDaysOf(tx, userId, [activity.occurredAt]);
    });
    await this.cache.invalidate(userId);
  }

  async books(userId: string): Promise<BookProgress[]> {
    return this.prisma.$queryRaw<BookProgress[]>`
      SELECT b.id::text, b.title, b.author, b.status::text, b.total_pages AS "totalPages",
             coalesce(sum(r.pages_read), 0)::float8 AS "pagesRead",
             to_char(max(a.occurred_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
               AS "lastReadAt"
      FROM books b
      LEFT JOIN reading_sessions r ON r.book_id = b.id
      LEFT JOIN activities a ON a.id = r.activity_id
      WHERE b.user_id = ${userId}::uuid
      GROUP BY b.id
      ORDER BY (b.status = 'READING') DESC, max(a.occurred_at) DESC NULLS LAST, b.title
      LIMIT 100`;
  }

  private async upsertBook(
    tx: Prisma.TransactionClient,
    userId: string,
    input: Extract<CreateActivityInput, { type: 'READING_SESSION' }>,
  ): Promise<string> {
    const { bookTitle: title, author = '', totalPages, finished } = input;
    const finish = finished
      ? { status: 'FINISHED' as const, finishedAt: new Date(input.startedAt) }
      : {};
    const book = await tx.book.upsert({
      where: { userId_title_author: { userId, title, author } },
      create: { userId, title, author, totalPages, ...finish },
      update: { totalPages, ...finish },
    });
    return book.id;
  }

  /** Converts inclusive local dates to instants, with the timezone rules Postgres uses elsewhere. */
  private async instantsOf(
    userId: string,
    from?: string,
    to?: string,
  ): Promise<Prisma.DateTimeFilter | undefined> {
    if (!from && !to) return undefined;
    const [bounds] = await this.prisma.$queryRaw<{ gte: Date | null; lt: Date | null }[]>`
      SELECT ${from ?? null}::date::timestamp AT TIME ZONE timezone AS gte,
             (${to ?? null}::date + 1)::timestamp AT TIME ZONE timezone AS lt
      FROM user_preferences WHERE user_id = ${userId}::uuid`;
    return { gte: bounds?.gte ?? undefined, lt: bounds?.lt ?? undefined };
  }
}

function toRow(
  userId: string,
  input: CreateActivityInput,
  bookId: string | undefined,
): Prisma.ActivityUncheckedCreateInput {
  const startedAt = new Date(input.startedAt);
  const durationMinutes = 'durationMinutes' in input ? input.durationMinutes : undefined;
  const endedAt = new Date(startedAt.getTime() + (durationMinutes ?? 0) * 60_000);
  const base = {
    userId,
    sourceId: MANUAL_SOURCE,
    type: input.type,
    category: CATEGORY_BY_TYPE[input.type],
    occurredAt: startedAt,
    startedAt,
    endedAt,
    durationMinutes,
  };
  switch (input.type) {
    case 'WORKOUT': {
      const { workoutType, distanceMeters, calories } = input;
      return {
        ...base,
        title: workoutType === 'other' ? 'Workout' : capitalize(workoutType),
        fitness: { create: { workoutType, distanceMeters, calories } },
      };
    }
    case 'SLEEP':
      // A night belongs to the day you wake up.
      return {
        ...base,
        occurredAt: endedAt,
        title: 'Sleep',
        sleep: { create: { quality: input.quality } },
      };
    case 'READING_SESSION':
      return {
        ...base,
        title: input.bookTitle,
        reading: { create: { bookId, pagesRead: input.pagesRead } },
      };
    case 'FOCUS_SESSION':
      return { ...base, title: input.title, focus: { create: { project: input.project } } };
    case 'TASK_COMPLETED':
    case 'LEARNING_SESSION':
      return { ...base, title: input.title, productivity: { create: { project: input.project } } };
  }
}

const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
