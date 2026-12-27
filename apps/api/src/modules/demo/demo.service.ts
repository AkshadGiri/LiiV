import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { RollupService } from '../analytics/rollup.service';
import { generateDemoData } from './demo.generator';

const DEMO_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Every visitor gets a private workspace filled with simulated records. It is an ordinary account
 * flagged `isDemo`, so demo and real data can never share a user.
 */
@Injectable()
export class DemoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rollups: RollupService,
  ) {}

  async create(timezone = 'UTC'): Promise<string> {
    await this.deleteExpired();
    const userId = randomUUID();
    const now = new Date();
    const data = generateDemoData(userId, timezone, now);
    await this.prisma.$transaction(
      async (tx) => {
        await tx.user.create({
          data: {
            id: userId,
            // ".invalid" is reserved, so no mail can ever be delivered.
            email: `${userId}@demo.liiv.invalid`,
            emailVerifiedAt: now,
            isDemo: true,
            demoExpiresAt: new Date(now.getTime() + DEMO_TTL_MS),
            profile: { create: { displayName: 'Demo visitor' } },
            preference: { create: { timezone } },
          },
        });
        await tx.book.createMany({ data: data.books });
        await tx.activity.createMany({ data: data.activities });
        await tx.codingActivity.createMany({ data: data.coding });
        await tx.fitnessActivity.createMany({ data: data.fitness });
        await tx.sleepRecord.createMany({ data: data.sleep });
        await tx.readingSession.createMany({ data: data.reading });
        await tx.focusSession.createMany({ data: data.focus });
        await tx.productivityRecord.createMany({ data: data.productivity });
        await this.rollups.rebuildAll(tx, userId);
      },
      { timeout: 30_000 },
    );
    return userId;
  }

  async deleteExpired(): Promise<number> {
    const { count } = await this.prisma.user.deleteMany({
      where: { isDemo: true, demoExpiresAt: { lt: new Date() } },
    });
    return count;
  }
}
