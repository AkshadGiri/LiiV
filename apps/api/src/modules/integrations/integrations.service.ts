import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  type ConnectError,
  type IntegrationId,
  integrationIdSchema,
  type IntegrationInfo,
  type SyncRunInfo,
} from '@liiv/shared';
import type { Integration, JobStatus, SyncRun } from '@prisma/client';
import { z } from 'zod';
import { ENV } from '../../config/config.module';
import type { Env } from '../../config/env';
import { PrismaService } from '../../database/prisma.service';
import { ActivityWriter } from '../activities/activity.writer';
import { AuditService } from '../audit/audit.service';
import { RollupService } from '../analytics/rollup.service';
import {
  DEFAULT_OAUTH_ENDPOINTS,
  OAUTH_ENDPOINTS,
  type OAuthEndpoints,
} from '../auth/oauth/oauth.providers';
import { OAuthStateService } from '../auth/oauth/oauth-state.service';
import { ConnectionService, toProvider } from './connection.service';
import { type ConnectedAccount, MissingScopeError } from './integration.adapter';
import { SyncService } from './sync.service';

const RUN_HISTORY = 20;
const HEALTH_DAYS = 30;
const pendingSchema = z.object({ userId: z.string(), includePrivate: z.boolean() });

/** An expected failure that the integrations page explains to the user. */
export class ConnectFlowError extends Error {
  constructor(readonly code: ConnectError) {
    super(code);
  }
}

@Injectable()
export class IntegrationsService {
  private readonly logger = new Logger(IntegrationsService.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(OAUTH_ENDPOINTS) private readonly endpoints: Record<string, OAuthEndpoints>,
    private readonly prisma: PrismaService,
    private readonly states: OAuthStateService,
    private readonly connections: ConnectionService,
    private readonly syncs: SyncService,
    private readonly writer: ActivityWriter,
    private readonly rollups: RollupService,
    private readonly audit: AuditService,
  ) {}

  async list(userId: string): Promise<IntegrationInfo[]> {
    const rows = await this.prisma.integration.findMany({
      where: { userId },
      include: { runs: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    const outcomes = await this.prisma.syncRun.groupBy({
      by: ['integrationId', 'status'],
      where: {
        integration: { userId },
        finishedAt: { gte: new Date(Date.now() - HEALTH_DAYS * 86_400_000) },
      },
      _count: true,
    });
    const countOf = (integrationId: string, status: JobStatus) =>
      outcomes.find((row) => row.integrationId === integrationId && row.status === status)
        ?._count ?? 0;
    return integrationIdSchema.options.map((id) => {
      const row = rows.find(({ provider }) => provider === toProvider(id));
      return {
        id,
        available: this.connections.client(toProvider(id)) !== null,
        connection: row
          ? {
              accountLabel: row.accountLabel,
              status: row.status,
              includesPrivate: row.includesPrivate,
              connectedAt: row.createdAt.toISOString(),
              lastSyncedAt: row.lastSyncedAt?.toISOString() ?? null,
              nextSyncAt: row.nextSyncAt?.toISOString() ?? null,
              latestRun: row.runs[0] ? toRunInfo(row.runs[0]) : null,
              recent: {
                succeeded: countOf(row.id, 'SUCCEEDED'),
                failed: countOf(row.id, 'FAILED'),
              },
            }
          : null,
      };
    });
  }

  /** Returns the provider's consent page and the state, which the caller binds to the browser. */
  async beginConnect(
    userId: string,
    id: IntegrationId,
    includePrivate: boolean,
  ): Promise<{ url: string; state: string }> {
    const provider = toProvider(id);
    const client = this.connections.client(provider);
    if (!client) throw new NotFoundException('This integration is not configured.');
    const { isDemo } = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (isDemo) throw new ForbiddenException('Demo workspaces cannot connect real accounts.');

    const adapter = this.connections.adapter(provider);
    const { state, challenge } = await this.states.issue(purposeOf(id), { userId, includePrivate });
    const endpoint =
      this.endpoints[adapter.oauthProvider] ?? DEFAULT_OAUTH_ENDPOINTS[adapter.oauthProvider];
    const url = new URL(endpoint.authorizeUrl);
    url.search = new URLSearchParams({
      response_type: 'code',
      client_id: client.id,
      redirect_uri: this.redirectUri(id),
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
      ...adapter.authorization({ includePrivate }),
    }).toString();
    return { url: url.toString(), state };
  }

  async completeConnect(
    userId: string,
    id: IntegrationId,
    query: { code?: string; state?: string; error?: string },
    browserState: string | undefined,
  ): Promise<void> {
    const provider = toProvider(id);
    const pending = await this.states.consume(purposeOf(id), query.state, browserState);
    const data = pendingSchema.safeParse(pending?.data);
    // The signed-in user must be the one who started, or data could reach another account.
    if (!pending || !data.success || data.data.userId !== userId) {
      throw new ConnectFlowError('connect_expired');
    }
    if (query.error || !query.code) throw new ConnectFlowError('connect_cancelled');
    const client = this.connections.client(provider);
    if (!client) throw new ConnectFlowError('connect_failed');

    let account: ConnectedAccount;
    try {
      account = await this.connections.adapter(provider).authenticate({
        grant_type: 'authorization_code',
        client_id: client.id,
        client_secret: client.secret,
        code: query.code,
        redirect_uri: this.redirectUri(id),
        code_verifier: pending.verifier,
      });
    } catch (error) {
      if (error instanceof MissingScopeError) throw new ConnectFlowError('connect_scope');
      this.logger.warn(`Connecting ${id} failed (${error instanceof Error ? error.name : ''})`);
      throw new ConnectFlowError('connect_failed');
    }
    const integration = await this.save(userId, id, account, data.data.includePrivate);
    await this.audit.record(userId, 'integration.connected', { provider: id });
    await this.syncs.start(integration.id, 'CONNECT').catch((error: unknown) => {
      // The connection is saved, so the user can start the sync again from the page.
      if (!(error instanceof ConflictException)) this.logger.warn('The first sync did not start');
    });
  }

  async sync(userId: string, id: IntegrationId): Promise<SyncRunInfo> {
    const integration = await this.find(userId, id);
    if (integration.status === 'NEEDS_REAUTH') {
      throw new ConflictException('Reconnect this integration first.');
    }
    return toRunInfo(await this.syncs.start(integration.id, 'MANUAL'));
  }

  async runs(userId: string, id: IntegrationId): Promise<SyncRunInfo[]> {
    const { id: integrationId } = await this.find(userId, id);
    const runs = await this.prisma.syncRun.findMany({
      where: { integrationId },
      orderBy: { createdAt: 'desc' },
      take: RUN_HISTORY,
    });
    return runs.map(toRunInfo);
  }

  /** Deletes the tokens and sync history, and the imported records if asked to. */
  async disconnect(userId: string, id: IntegrationId, deleteRecords: boolean): Promise<void> {
    const integration = await this.find(userId, id);
    if (deleteRecords) {
      await this.writer.remove(userId, { sourceId: id }, async (tx) => {
        await tx.integration.deleteMany({ where: { id: integration.id } });
      });
    } else {
      await this.prisma.$transaction(async (tx) => {
        await this.rollups.lock(tx, userId);
        await tx.integration.deleteMany({ where: { id: integration.id } });
      });
    }
    await this.connections.revoke(integration);
    await this.audit.record(userId, 'integration.disconnected', { provider: id, deleteRecords });
  }

  private async save(
    userId: string,
    id: IntegrationId,
    { credentials, accountId, accountLabel }: ConnectedAccount,
    includesPrivate: boolean,
  ): Promise<Integration> {
    const provider = toProvider(id);
    const key = { userId, provider };
    const existing = await this.prisma.integration.findUnique({
      where: { userId_provider: key },
    });
    const data = {
      status: 'ACTIVE' as const,
      accountId,
      accountLabel,
      includesPrivate,
      credentials: this.connections.seal(key, credentials),
      // Lets the scheduler step in if the first sync cannot be queued.
      nextSyncAt: new Date(),
    };
    // Different access can reveal older records, so start from the beginning again.
    const sameAccess =
      existing?.accountId === accountId && existing.includesPrivate === includesPrivate;
    return this.prisma.integration.upsert({
      where: { userId_provider: key },
      create: { ...key, ...data },
      update: { ...data, cursor: sameAccess ? undefined : null },
    });
  }

  private async find(userId: string, id: IntegrationId): Promise<Integration> {
    const integration = await this.prisma.integration.findUnique({
      where: { userId_provider: { userId, provider: toProvider(id) } },
    });
    if (!integration) throw new NotFoundException('This integration is not connected.');
    return integration;
  }

  private redirectUri(id: IntegrationId): string {
    return `${this.env.WEB_ORIGIN}/api/integrations/${id}/callback`;
  }
}

const purposeOf = (id: IntegrationId) => `connect:${id}`;

function toRunInfo(run: SyncRun): SyncRunInfo {
  const { id, trigger, status, created, updated, deleted, message } = run;
  return {
    id,
    trigger,
    status,
    created,
    updated,
    deleted,
    message,
    createdAt: run.createdAt.toISOString(),
    finishedAt: run.finishedAt?.toISOString() ?? null,
  };
}
