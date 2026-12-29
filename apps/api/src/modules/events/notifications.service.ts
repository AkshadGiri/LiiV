import { Injectable } from '@nestjs/common';
import type { Notifications } from '@liiv/shared';
import type { NotificationTone } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';

const SHOWN = 20;
const KEPT_DAYS = 90;
const KEY_WARNING_DAYS = 7;
const DAY_MS = 86_400_000;

export interface NewNotification {
  tone: NotificationTone;
  title: string;
  detail: string;
  href: string;
  /** With a key, the user is told only once. */
  key?: string;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string): Promise<Notifications> {
    const [unread, rows] = await Promise.all([
      this.prisma.notification.count({ where: { userId, readAt: null } }),
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: SHOWN,
      }),
    ]);
    return {
      unread,
      items: rows.map(({ id, tone, title, detail, href, readAt, createdAt }) => ({
        id,
        tone: tone === 'PROBLEM' ? 'problem' : 'info',
        title,
        detail,
        href,
        read: readAt !== null,
        createdAt: createdAt.toISOString(),
      })),
    };
  }

  async markAllRead(userId: string): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
  }

  async add(userId: string, notification: NewNotification): Promise<void> {
    await this.prisma.notification.createMany({
      data: { userId, ...notification },
      skipDuplicates: true,
    });
  }

  async warnAboutExpiringKeys(): Promise<void> {
    const now = new Date();
    const keys = await this.prisma.apiKey.findMany({
      where: {
        revokedAt: null,
        expiresAt: { gt: now, lt: new Date(now.getTime() + KEY_WARNING_DAYS * DAY_MS) },
      },
      select: { id: true, userId: true, name: true },
    });
    await this.prisma.notification.createMany({
      data: keys.map(({ id, userId, name }) => ({
        userId,
        tone: 'PROBLEM' as const,
        title: 'An API key expires soon',
        detail: `“${name}” stops working within ${KEY_WARNING_DAYS} days.`,
        href: '/developer',
        key: `key-expiring:${id}`,
      })),
      skipDuplicates: true,
    });
  }

  async deleteOld(): Promise<void> {
    const oldest = new Date(Date.now() - KEPT_DAYS * DAY_MS);
    await this.prisma.notification.deleteMany({ where: { createdAt: { lt: oldest } } });
  }
}
