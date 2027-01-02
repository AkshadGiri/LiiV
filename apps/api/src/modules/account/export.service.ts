import { Injectable } from '@nestjs/common';
import type { ActivityItem } from '@liiv/shared';
import { PrismaService } from '../../database/prisma.service';
import { ACTIVITY_INCLUDE, toActivityItem } from '../activities/activity.mapper';

const BATCH = 500;

const DETAIL_COLUMNS = [
  'repository',
  'reference',
  'additions',
  'deletions',
  'state',
  'workoutType',
  'distanceMeters',
  'calories',
  'avgHeartRate',
  'steps',
  'quality',
  'deepMinutes',
  'remMinutes',
  'awakeMinutes',
  'bookTitle',
  'author',
  'pagesRead',
  'project',
  'interruptions',
  'attendeeCount',
];
const snakeCase = (name: string) => name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
const CSV_HEADER = [
  'id',
  'occurred_at',
  'started_at',
  'ended_at',
  'category',
  'type',
  'title',
  'source',
  'duration_minutes',
  'url',
  ...DETAIL_COLUMNS.map(snakeCase),
];

/** Text that starts like a formula would run in a spreadsheet, so it gets a leading apostrophe. */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Streams a copy of everything LiiV holds about a user, except secrets. */
@Injectable()
export class ExportService {
  constructor(private readonly prisma: PrismaService) {}

  /** Every record as one table. */
  async *csv(userId: string): AsyncGenerator<string> {
    // The byte order mark makes Excel read the file as UTF-8.
    yield `\uFEFF${CSV_HEADER.join(',')}\r\n`;
    for await (const batch of this.activities(userId)) {
      yield batch
        .map((item) =>
          [
            item.id,
            item.occurredAt,
            item.startedAt,
            item.endedAt,
            item.category,
            item.type,
            item.title,
            item.source.name,
            item.durationMinutes,
            item.url,
            ...DETAIL_COLUMNS.map((name) => item.details[name]),
          ]
            .map(csvCell)
            .join(','),
        )
        .join('\r\n')
        .concat('\r\n');
    }
  }

  /** Records, settings and history as one JSON document. */
  async *json(userId: string): AsyncGenerator<string> {
    const everything = await this.everythingElse(userId);
    // Records come last and in batches, so a large vault never has to fit in memory.
    yield `${JSON.stringify(everything, null, 2).slice(0, -2)},\n  "activities": [`;
    let separator = '\n    ';
    for await (const batch of this.activities(userId)) {
      for (const item of batch) {
        yield separator + JSON.stringify(item);
        separator = ',\n    ';
      }
    }
    yield '\n  ]\n}\n';
  }

  private async everythingElse(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        email: true,
        emailVerifiedAt: true,
        createdAt: true,
        profile: { select: { displayName: true, avatarUrl: true } },
        preference: {
          select: { timezone: true, aiEnabled: true, aiCategories: true, apiCategories: true },
        },
        oauthAccounts: { select: { provider: true, createdAt: true } },
        sessions: { select: { userAgent: true, createdAt: true, lastUsedAt: true } },
        books: { omit: { userId: true } },
        integrations: {
          select: {
            provider: true,
            status: true,
            accountLabel: true,
            includesPrivate: true,
            lastSyncedAt: true,
            createdAt: true,
          },
        },
        imports: { omit: { userId: true, content: true } },
        insightAnswers: { omit: { userId: true } },
        insightReports: { omit: { userId: true } },
        dashboards: { omit: { userId: true } },
        goals: { omit: { userId: true } },
        apiKeys: {
          select: { name: true, preview: true, scopes: true, createdAt: true, expiresAt: true },
        },
        webhooks: { select: { url: true, events: true, enabled: true, createdAt: true } },
        notifications: { omit: { userId: true, key: true } },
        auditLogs: { select: { action: true, metadata: true, createdAt: true } },
      },
    });
    const { email, emailVerifiedAt, createdAt, profile, preference, ...lists } = user;
    return {
      exportedAt: new Date(),
      account: { email, emailVerifiedAt, createdAt, ...profile },
      preferences: preference,
      ...lists,
    };
  }

  private async *activities(userId: string): AsyncGenerator<ActivityItem[]> {
    let last: string | undefined;
    for (;;) {
      const rows = await this.prisma.activity.findMany({
        where: { userId },
        include: ACTIVITY_INCLUDE,
        orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
        take: BATCH,
        ...(last && { cursor: { id: last }, skip: 1 }),
      });
      if (rows.length > 0) yield rows.map(toActivityItem);
      if (rows.length < BATCH) return;
      last = rows.at(-1)!.id;
    }
  }
}
