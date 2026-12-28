import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { AnalyticsCache } from '../analytics/analytics.cache';
import { RollupService } from '../analytics/rollup.service';
import { type ActivityRecord, type BookInput, categoryOf } from './activity.records';

type Tx = Prisma.TransactionClient;

/** Keeps each statement well below Postgres' limit of 65,535 parameters. */
const CHUNK = 1_000;
const TRANSACTION_TIMEOUT_MS = 60_000;

const EXISTING_SELECT = {
  id: true,
  externalId: true,
  type: true,
  title: true,
  url: true,
  occurredAt: true,
  startedAt: true,
  endedAt: true,
  durationMinutes: true,
  coding: true,
  fitness: true,
  sleep: true,
  reading: true,
  focus: true,
  productivity: true,
} satisfies Prisma.ActivitySelect;
type Existing = Prisma.ActivityGetPayload<{ select: typeof EXISTING_SELECT }>;

export interface WriteResult {
  created: number;
  updated: number;
  deleted: number;
  /** Records that were already stored and did not need a change. */
  unchanged: number;
  /** New and replaced records, in the order they were given. */
  insertedIds: string[];
}

export interface WriteOptions {
  sourceId: string;
  importId?: string;
  /**
   * Set when `records` is everything the source has in this period. Stored records from the
   * source that are missing from it, such as cancelled meetings, are then deleted.
   */
  completeWithin?: { from: Date; to: Date };
  /** Runs first inside the transaction. Throwing cancels the write. */
  before?: (tx: Tx) => Promise<void>;
  /** Runs last inside the transaction, so bookkeeping commits together with the records. */
  after?: (tx: Tx, result: WriteResult) => Promise<void>;
}

/**
 * The only code that stores activities, except for the demo. Records with a known external ID
 * are updated instead of duplicated, and daily totals change in the same transaction.
 */
@Injectable()
export class ActivityWriter {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rollups: RollupService,
    private readonly cache: AnalyticsCache,
  ) {}

  async write(
    userId: string,
    records: ActivityRecord[],
    options: WriteOptions,
  ): Promise<WriteResult> {
    const result = await this.transaction(userId, async (tx) => {
      await options.before?.(tx);
      const touched: Date[] = [];
      const stale: string[] = [];
      const fresh: ActivityRecord[] = [];
      const counts: WriteResult = {
        created: 0,
        updated: 0,
        deleted: 0,
        unchanged: 0,
        insertedIds: [],
      };

      // A source can list the same record twice, for example a commit in a fork.
      const incoming = new Map<string, ActivityRecord>();
      for (const record of records) {
        if (record.externalId === null) fresh.push(record);
        else incoming.set(record.externalId, record);
      }
      const existing = await this.findExisting(tx, userId, options.sourceId, [...incoming.keys()]);
      for (const [externalId, record] of incoming) {
        const row = existing.get(externalId);
        if (!row) {
          fresh.push(record);
          counts.created += 1;
        } else if (isSame(row, record)) {
          counts.unchanged += 1;
        } else {
          // Replacing the row also covers a type change, which moves details to another table.
          stale.push(row.id);
          fresh.push(record);
          touched.push(row.occurredAt);
          counts.updated += 1;
        }
      }
      counts.created += records.filter(({ externalId }) => externalId === null).length;

      if (options.completeWithin) {
        const { from, to } = options.completeWithin;
        const stored = await tx.activity.findMany({
          where: { userId, sourceId: options.sourceId, occurredAt: { gte: from, lte: to } },
          select: { id: true, externalId: true, occurredAt: true },
        });
        for (const row of stored) {
          if (row.externalId !== null && incoming.has(row.externalId)) continue;
          stale.push(row.id);
          touched.push(row.occurredAt);
          counts.deleted += 1;
        }
      }

      const keptIds = new Map([...existing].map(([externalId, row]) => [externalId, row.id]));
      for (const ids of chunks(stale)) await tx.activity.deleteMany({ where: { id: { in: ids } } });
      counts.insertedIds = await this.insert(tx, userId, fresh, options, keptIds);
      touched.push(...fresh.map(({ occurredAt }) => occurredAt));
      await this.rollups.rebuildDaysOf(tx, userId, touched);
      await options.after?.(tx, counts);
      return counts;
    });
    if (result.created + result.updated + result.deleted > 0) await this.cache.invalidate(userId);
    return result;
  }

  /** Deletes matching activities, and books that only those activities had introduced. */
  async remove(
    userId: string,
    where: Prisma.ActivityWhereInput,
    after?: (tx: Tx) => Promise<void>,
  ): Promise<number> {
    const removed = await this.transaction(userId, async (tx) => {
      const rows = await tx.activity.findMany({
        where: { ...where, userId },
        select: { id: true, occurredAt: true, reading: { select: { bookId: true } } },
      });
      for (const part of chunks(rows)) {
        await tx.activity.deleteMany({ where: { id: { in: part.map(({ id }) => id) } } });
      }
      const bookIds = [...new Set(rows.flatMap(({ reading }) => reading?.bookId ?? []))];
      for (const ids of chunks(bookIds)) {
        await tx.book.deleteMany({ where: { id: { in: ids }, sessions: { none: {} } } });
      }
      await this.rollups.rebuildDaysOf(
        tx,
        userId,
        rows.map(({ occurredAt }) => occurredAt),
      );
      await after?.(tx);
      return rows.length;
    });
    if (removed > 0) await this.cache.invalidate(userId);
    return removed;
  }

  private transaction<T>(userId: string, work: (tx: Tx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(
      async (tx) => {
        await this.rollups.lock(tx, userId);
        return work(tx);
      },
      { timeout: TRANSACTION_TIMEOUT_MS, maxWait: 10_000 },
    );
  }

  private async findExisting(
    tx: Tx,
    userId: string,
    sourceId: string,
    externalIds: string[],
  ): Promise<Map<string, Existing>> {
    const found = new Map<string, Existing>();
    for (const ids of chunks(externalIds)) {
      const rows = await tx.activity.findMany({
        where: { userId, sourceId, externalId: { in: ids } },
        select: EXISTING_SELECT,
      });
      for (const row of rows) if (row.externalId) found.set(row.externalId, row);
    }
    return found;
  }

  private async insert(
    tx: Tx,
    userId: string,
    records: ActivityRecord[],
    { sourceId, importId }: WriteOptions,
    keptIds: Map<string, string>,
  ): Promise<string[]> {
    const inserted: string[] = [];
    const books = await this.upsertBooks(tx, userId, records);
    for (const part of chunks(records)) {
      const rows = part.map((record) => ({
        record,
        // An updated record keeps its ID, so links to it stay valid.
        id: (record.externalId && keptIds.get(record.externalId)) || randomUUID(),
      }));
      inserted.push(...rows.map(({ id }) => id));
      await tx.activity.createMany({
        data: rows.map(({ id, record }) => ({
          id,
          userId,
          sourceId,
          importId,
          externalId: record.externalId,
          type: record.type,
          category: categoryOf(record),
          title: record.title,
          url: record.url,
          occurredAt: record.occurredAt,
          startedAt: record.startedAt,
          endedAt: record.endedAt,
          durationMinutes: record.durationMinutes,
        })),
      });
      const details = <T extends ActivityRecord['detail']['table']>(table: T) =>
        rows.flatMap(({ id, record: { detail } }) =>
          detail.table === table
            ? [{ activityId: id, detail: detail as Extract<typeof detail, { table: T }> }]
            : [],
        );
      const flat = <D extends { data: object }>(items: { activityId: string; detail: D }[]) =>
        items.map(({ activityId, detail }) => ({
          activityId,
          ...(detail.data as D['data']),
        }));
      await tx.codingActivity.createMany({ data: flat(details('coding')) });
      await tx.fitnessActivity.createMany({ data: flat(details('fitness')) });
      await tx.sleepRecord.createMany({ data: flat(details('sleep')) });
      await tx.focusSession.createMany({ data: flat(details('focus')) });
      await tx.productivityRecord.createMany({ data: flat(details('productivity')) });
      await tx.readingSession.createMany({
        data: details('reading').map(({ activityId, detail }) => ({
          activityId,
          bookId: books.get(bookKey(detail.book)),
          ...detail.data,
        })),
      });
    }
    return inserted;
  }

  private async upsertBooks(
    tx: Tx,
    userId: string,
    records: ActivityRecord[],
  ): Promise<Map<string, string>> {
    const books = new Map<string, BookInput & { finishedAt?: Date }>();
    for (const { detail, startedAt } of records) {
      if (detail.table !== 'reading') continue;
      const key = bookKey(detail.book);
      const known = books.get(key);
      books.set(key, {
        ...detail.book,
        totalPages: detail.book.totalPages ?? known?.totalPages,
        finishedAt: detail.book.finished ? startedAt : known?.finishedAt,
      });
    }
    const ids = new Map<string, string>();
    for (const [key, { title, author, totalPages, finishedAt }] of books) {
      const finish = finishedAt ? { status: 'FINISHED' as const, finishedAt } : {};
      const { id } = await tx.book.upsert({
        where: { userId_title_author: { userId, title, author } },
        create: { userId, title, author, totalPages, ...finish },
        update: { totalPages, ...finish },
      });
      ids.set(key, id);
    }
    return ids;
  }
}

const bookKey = ({ title, author }: BookInput) => JSON.stringify([title, author]);

function* chunks<T>(items: T[]): Generator<T[]> {
  for (let start = 0; start < items.length; start += CHUNK) yield items.slice(start, start + CHUNK);
}

function isSame(row: Existing, record: ActivityRecord): boolean {
  const stored = row[record.detail.table] as Record<string, unknown> | null;
  return (
    stored !== null &&
    row.type === record.type &&
    row.title === record.title &&
    row.url === record.url &&
    row.durationMinutes === record.durationMinutes &&
    row.occurredAt.getTime() === record.occurredAt.getTime() &&
    row.startedAt?.getTime() === record.startedAt.getTime() &&
    row.endedAt?.getTime() === record.endedAt.getTime() &&
    Object.entries(record.detail.data).every(([key, value]) => stored[key] === (value ?? null))
  );
}
