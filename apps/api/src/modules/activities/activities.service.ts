import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  type ActivityItem,
  type BookProgress,
  type BookStatus,
  type CreateActivityInput,
  type ListActivitiesQuery,
} from '@liiv/shared';
import { Prisma } from '@prisma/client';
import { Page } from '../../common/response.interceptor';
import { PrismaService } from '../../database/prisma.service';
import { EventsService } from '../events/events.service';
import { ACTIVITY_INCLUDE, toActivityItem } from './activity.mapper';
import { toRecord } from './activity.records';
import { ActivityWriter } from './activity.writer';

const MANUAL_SOURCE = 'manual';

@Injectable()
export class ActivitiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly writer: ActivityWriter,
    private readonly events: EventsService,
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
    const { insertedIds } = await this.writer.write(userId, [toRecord(input)], {
      sourceId: MANUAL_SOURCE,
    });
    const activity = await this.get(userId, insertedIds[0]!);
    const { id, type, category } = activity;
    await this.events.emit(userId, {
      type: 'activity.created',
      category,
      data: { activityId: id, activityType: type, category },
    });
    return activity;
  }

  /** Imported records would return with the next sync, so only manual ones can be deleted. */
  async delete(userId: string, id: string): Promise<void> {
    const activity = await this.prisma.activity.findFirst({ where: { id, userId } });
    if (!activity) throw new NotFoundException('Activity not found.');
    if (activity.sourceId !== MANUAL_SOURCE) {
      throw new ForbiddenException('Only manual entries can be deleted.');
    }
    await this.writer.remove(userId, { id });
  }

  async books(userId: string, status?: BookStatus): Promise<BookProgress[]> {
    const byStatus = status ? Prisma.sql`AND b.status = ${status}::"BookStatus"` : Prisma.empty;
    return this.prisma.$queryRaw<BookProgress[]>`
      SELECT b.id::text, b.title, b.author, b.status::text, b.total_pages AS "totalPages",
             coalesce(sum(r.pages_read), 0)::float8 AS "pagesRead",
             to_char(max(a.occurred_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
               AS "lastReadAt"
      FROM books b
      LEFT JOIN reading_sessions r ON r.book_id = b.id
      LEFT JOIN activities a ON a.id = r.activity_id
      WHERE b.user_id = ${userId}::uuid ${byStatus}
      GROUP BY b.id
      ORDER BY (b.status = 'READING') DESC, max(a.occurred_at) DESC NULLS LAST, b.title
      LIMIT 100`;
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
