import { Injectable, type OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { JobsService } from '../../jobs/jobs.service';
import { DemoService } from '../demo/demo.service';
import { ApiUsageService } from '../developer/api-usage.service';
import { NotificationsService } from '../events/notifications.service';
import { WebhooksService } from '../events/webhooks.service';
import { ImportsService } from '../imports/imports.service';
import { InsightsService } from '../insights/insights.service';
import { SyncService } from '../integrations/sync.service';

const MINUTE_MS = 60_000;
const RUN_HISTORY_DAYS = 90;

/** Recurring work that no request triggers. */
@Injectable()
export class MaintenanceService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobsService,
    private readonly syncs: SyncService,
    private readonly imports: ImportsService,
    private readonly demos: DemoService,
    private readonly apiUsage: ApiUsageService,
    private readonly insights: InsightsService,
    private readonly webhooks: WebhooksService,
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit(): void {
    this.jobs.registerRecurring('sync-due', 5 * MINUTE_MS, () => this.syncDue());
    this.jobs.registerRecurring('clean-up', 60 * MINUTE_MS, () => this.cleanUp());
    this.jobs.registerRecurring('weekly-reports', 60 * MINUTE_MS, () =>
      this.insights.createDueReports(),
    );
  }

  async syncDue(): Promise<void> {
    await this.syncs.failLostRuns();
    await this.imports.failLost();
    await this.webhooks.requeueLost();
    await this.syncs.startDue();
  }

  async cleanUp(): Promise<void> {
    const now = new Date();
    const oldestRun = new Date(now.getTime() - RUN_HISTORY_DAYS * 24 * 60 * MINUTE_MS);
    await this.demos.deleteExpired();
    await this.apiUsage.deleteOld();
    await this.webhooks.deleteOld();
    await this.notifications.deleteOld();
    await this.notifications.warnAboutExpiringKeys();
    await this.prisma.session.deleteMany({ where: { expiresAt: { lt: now } } });
    await this.prisma.emailToken.deleteMany({ where: { expiresAt: { lt: now } } });
    await this.prisma.syncRun.deleteMany({
      where: { activeKey: null, createdAt: { lt: oldestRun } },
    });
  }
}
