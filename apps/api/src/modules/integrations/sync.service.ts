import { ConflictException, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import type { Integration, SyncRun, SyncTrigger } from '@prisma/client';
import { z } from 'zod';
import { isUniqueViolation } from '../../common/prisma-errors';
import { PrismaService } from '../../database/prisma.service';
import { type JobContext, JobsService, PermanentJobError } from '../../jobs/jobs.service';
import { ActivityWriter } from '../activities/activity.writer';
import { EventsService } from '../events/events.service';
import { ConnectionService, toId } from './connection.service';
import {
  ProviderRejectedError,
  ProviderUnavailableError,
  RateLimitedError,
  ReauthRequiredError,
} from './provider-client';

const JOB = 'sync';
export const SYNC_INTERVAL_MS = 6 * 60 * 60 * 1000;
/** A run that is still waiting for a provider after this long is given up. */
const MAX_RUN_AGE_MS = 12 * 60 * 60 * 1000;

const jobSchema = z.object({ runId: z.uuid() });

/** The user disconnected while the sync was running. */
class DisconnectedError extends Error {}

/** Imports data from connected providers. */
@Injectable()
export class SyncService implements OnModuleInit {
  private readonly logger = new Logger(SyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobsService,
    private readonly writer: ActivityWriter,
    private readonly connections: ConnectionService,
    private readonly events: EventsService,
  ) {}

  onModuleInit(): void {
    this.jobs.register(JOB, (data, context) => this.process(jobSchema.parse(data).runId, context));
  }

  /** Queues a sync. Only one can be unfinished per integration. */
  async start(integrationId: string, trigger: SyncTrigger): Promise<SyncRun> {
    let run: SyncRun;
    try {
      run = await this.prisma.syncRun.create({
        data: { integrationId, trigger, activeKey: integrationId },
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('A sync is already in progress.');
      throw error;
    }
    try {
      await this.jobs.add(JOB, run.id, { runId: run.id });
    } catch (error) {
      await this.finish(run.id, 'FAILED', 'The sync could not be started. Please try again.');
      throw error;
    }
    return run;
  }

  /** Queues every sync that is due. */
  async startDue(): Promise<void> {
    const due = await this.prisma.integration.findMany({
      where: {
        status: 'ACTIVE',
        nextSyncAt: { lte: new Date() },
        runs: { none: { activeKey: { not: null } } },
      },
      select: { id: true },
      take: 500,
    });
    for (const { id } of due) {
      // A manual sync may have started in the meantime.
      await this.start(id, 'SCHEDULED').catch((error: unknown) => {
        if (!(error instanceof ConflictException)) throw error;
      });
    }
  }

  /** Releases runs whose job was lost, which would otherwise block new ones forever. */
  async failLostRuns(): Promise<void> {
    const suspects = await this.prisma.syncRun.findMany({
      where: { activeKey: { not: null }, createdAt: { lt: new Date(Date.now() - 10 * 60_000) } },
      select: { id: true },
    });
    for (const { id } of suspects) {
      if (await this.jobs.exists(id)) continue;
      await this.finish(id, 'FAILED', 'The sync was interrupted.');
    }
  }

  private async process(runId: string, context: JobContext): Promise<void> {
    const run = await this.prisma.syncRun.findUnique({
      where: { id: runId },
      include: { integration: true },
    });
    if (!run?.activeKey) return; // Disconnected, or finished by an earlier attempt.
    await this.prisma.syncRun.update({
      where: { id: runId },
      data: { status: 'RUNNING', message: null },
    });
    try {
      await this.import(run, run.integration);
    } catch (error) {
      await this.handleFailure(run, error, context);
    }
  }

  private async import(run: SyncRun, integration: Integration): Promise<void> {
    const now = new Date();
    const adapter = this.connections.adapter(integration.provider);
    const { accessToken } = await this.connections.freshCredentials(integration);
    for await (const batch of adapter.fetchData({
      accessToken,
      cursor: integration.cursor,
      now,
    })) {
      if (batch.records.length === 0 && !batch.completeWithin) continue;
      await this.writer.write(integration.userId, batch.records, {
        sourceId: adapter.id,
        completeWithin: batch.completeWithin,
        // Disconnecting takes the same lock, so nothing is stored after it.
        before: async (tx) => {
          if ((await tx.integration.count({ where: { id: integration.id } })) === 0) {
            throw new DisconnectedError();
          }
        },
        // Earlier attempts stay counted, because their records are not created again.
        after: async (tx, { created, updated, deleted }) => {
          await tx.syncRun.update({
            where: { id: run.id },
            data: {
              created: { increment: created },
              updated: { increment: updated },
              deleted: { increment: deleted },
            },
          });
        },
      });
    }
    await this.prisma.$transaction([
      this.prisma.integration.updateMany({
        where: { id: integration.id },
        data: {
          cursor: now,
          lastSyncedAt: new Date(),
          nextSyncAt: new Date(Date.now() + SYNC_INTERVAL_MS),
        },
      }),
      this.prisma.syncRun.updateMany({
        where: { id: run.id },
        data: { status: 'SUCCEEDED', activeKey: null, finishedAt: new Date(), message: null },
      }),
    ]);
    const finished = await this.prisma.syncRun.findUnique({ where: { id: run.id } });
    if (!finished) return;
    const { created, updated, deleted } = finished;
    await this.events.emit(integration.userId, {
      type: 'sync.completed',
      category: adapter.category,
      data: { provider: adapter.id, runId: run.id, created, updated, deleted },
    });
  }

  private async handleFailure(
    run: SyncRun & { integration: Integration },
    error: unknown,
    context: JobContext,
  ): Promise<void> {
    if (error instanceof DisconnectedError) return;
    const { integration } = run;
    const expired = Date.now() - run.createdAt.getTime() > MAX_RUN_AGE_MS;

    if (error instanceof RateLimitedError && !expired) {
      await this.wait(
        run.id,
        'The provider limits how much can be read at once. Continuing later.',
      );
      return context.postpone(error.retryAt);
    }
    if (error instanceof ReauthRequiredError) {
      await this.prisma.integration.updateMany({
        where: { id: integration.id },
        data: { status: 'NEEDS_REAUTH', nextSyncAt: null },
      });
      const message = 'Access was withdrawn or has expired. Please reconnect.';
      await this.finish(run.id, 'FAILED', message);
      await this.tellAboutFailure(run, message, true);
      throw new PermanentJobError('Reauthorization required');
    }

    const temporary = error instanceof ProviderUnavailableError;
    if (!temporary && !(error instanceof ProviderRejectedError)) {
      this.logger.error('Sync failed', error instanceof Error ? error.stack : undefined);
    }
    if (!(error instanceof ProviderRejectedError) && !context.lastAttempt && !expired) {
      await this.wait(
        run.id,
        temporary
          ? 'The provider is not responding. Trying again.'
          : 'Trying again after a problem.',
      );
      throw error;
    }
    await this.prisma.integration.updateMany({
      where: { id: integration.id },
      data: { nextSyncAt: new Date(Date.now() + SYNC_INTERVAL_MS) },
    });
    const message = temporary
      ? 'The provider did not respond. The next sync will try again.'
      : 'The sync failed. The next one will try again.';
    await this.finish(run.id, 'FAILED', message);
    await this.tellAboutFailure(run, message, false);
    throw new PermanentJobError(error instanceof Error ? error.name : 'Sync failed');
  }

  private async tellAboutFailure(
    { id, integration }: SyncRun & { integration: Integration },
    message: string,
    needsAction: boolean,
  ): Promise<void> {
    const adapter = this.connections.adapter(integration.provider);
    const previous = await this.prisma.syncRun.findFirst({
      where: { integrationId: integration.id, id: { not: id }, finishedAt: { not: null } },
      orderBy: { createdAt: 'desc' },
    });
    await this.events.emit(
      integration.userId,
      {
        type: 'sync.failed',
        category: adapter.category,
        data: { provider: toId(integration.provider), runId: id },
      },
      // A provider that stays down is reported once, not every six hours.
      needsAction || previous?.status !== 'FAILED'
        ? {
            tone: 'PROBLEM',
            title: `${adapter.name} ${needsAction ? 'needs to be reconnected' : 'did not sync'}`,
            detail: message,
            href: '/integrations',
          }
        : undefined,
    );
  }

  private async wait(runId: string, message: string): Promise<void> {
    await this.prisma.syncRun.updateMany({
      where: { id: runId },
      data: { status: 'QUEUED', message },
    });
  }

  private async finish(runId: string, status: 'FAILED', message: string): Promise<void> {
    // updateMany: the run disappears when the user disconnects.
    await this.prisma.syncRun.updateMany({
      where: { id: runId },
      data: { status, message, activeKey: null, finishedAt: new Date() },
    });
  }
}
