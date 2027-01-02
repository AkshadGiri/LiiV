import { createHmac, randomUUID } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  type ActivityCategory,
  activityCategorySchema,
  type CreateWebhookInput,
  DELIVERY_LOG_DAYS,
  type DeliveryInfo,
  importKindSchema,
  integrationIdSchema,
  MAX_WEBHOOKS,
  type NewWebhook,
  type WebhookEvent,
  webhookEventSchema,
  type WebhookInfo,
} from '@liiv/shared';
import type { Prisma, Webhook, WebhookDelivery } from '@prisma/client';
import { z } from 'zod';
import { createToken } from '../../common/tokens';
import { ENV } from '../../config/config.module';
import type { Env } from '../../config/env';
import { PrismaService } from '../../database/prisma.service';
import { JOB_BACKOFF_MS, type JobContext, JobsService } from '../../jobs/jobs.service';
import { AuditService } from '../audit/audit.service';
import { ConnectionService, toProvider } from '../integrations/connection.service';
import { CredentialVault } from '../integrations/credential-vault';
import { NotificationsService } from './notifications.service';
import { postWebhook, refusalOf, WebhookSendError } from './webhook-sender';

const JOB = 'webhook';
const PING = 'ping';
const ATTEMPTS = 5;
/** Deliveries in a row that may fail for good before the webhook is switched off. */
const MAX_FAILURES = 10;
const HISTORY = 20;
const jobSchema = z.object({ deliveryId: z.uuid() });
const payloadSchema = z.record(z.string(), z.json());
const REFUSED_RESEND = 'This delivery cannot be sent again.';

export interface AppEvent {
  type: WebhookEvent;
  /** What the event reveals something about. Privacy settings can hold it back. */
  category?: ActivityCategory;
  /** IDs and counts only. Receivers read the details through the API, with its permissions. */
  data: Record<string, string | number>;
}

/** Tells the user's own programs about events, with signed requests. */
@Injectable()
export class WebhooksService implements OnModuleInit {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(JOB_BACKOFF_MS) private readonly backoffMs: number,
    private readonly prisma: PrismaService,
    private readonly jobs: JobsService,
    private readonly vault: CredentialVault,
    private readonly connections: ConnectionService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit(): void {
    this.jobs.register(JOB, (data, context) =>
      this.deliver(jobSchema.parse(data).deliveryId, context),
    );
  }

  async list(userId: string): Promise<WebhookInfo[]> {
    const rows = await this.prisma.webhook.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toInfo);
  }

  async create(userId: string, { url, events }: CreateWebhookInput): Promise<NewWebhook> {
    if (!this.vault.available) {
      throw new ServiceUnavailableException('This server has no ENCRYPTION_KEY for webhooks.');
    }
    const { isDemo } = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    // Anyone can start a demo, so it must not make this server send requests.
    if (isDemo) throw new ForbiddenException('Demo workspaces cannot use webhooks.');
    const refusal = refusalOf(url, this.env.WEBHOOKS_ALLOW_LOCAL);
    if (refusal) throw new UnprocessableEntityException(refusal);
    if ((await this.prisma.webhook.count({ where: { userId } })) >= MAX_WEBHOOKS) {
      throw new ConflictException(`You can have up to ${MAX_WEBHOOKS} webhooks.`);
    }
    const id = randomUUID();
    const secret = `whsec_${createToken()}`;
    const row = await this.prisma.webhook.create({
      data: { id, userId, url, events, secret: this.vault.seal(secret, contextOf(id)) },
    });
    await this.audit.record(userId, 'webhook.created', { webhookId: id });
    return { ...toInfo(row), secret };
  }

  async setEnabled(userId: string, id: string, enabled: boolean): Promise<WebhookInfo> {
    await this.find(userId, id);
    const row = await this.prisma.webhook.update({ where: { id }, data: { enabled, failures: 0 } });
    return toInfo(row);
  }

  async remove(userId: string, id: string): Promise<void> {
    const { count } = await this.prisma.webhook.deleteMany({ where: { id, userId } });
    if (count === 0) throw new NotFoundException('Webhook not found.');
    await this.audit.record(userId, 'webhook.deleted', { webhookId: id });
  }

  async test(userId: string, id: string): Promise<DeliveryInfo> {
    const { enabled } = await this.find(userId, id);
    if (!enabled) throw new ConflictException('Switch this webhook on first.');
    return toDelivery(await this.enqueue(id, PING, { message: 'This is a test from LiiV.' }));
  }

  async deliveries(userId: string, id: string): Promise<DeliveryInfo[]> {
    await this.find(userId, id);
    const rows = await this.prisma.webhookDelivery.findMany({
      where: { webhookId: id },
      orderBy: { createdAt: 'desc' },
      take: HISTORY,
    });
    return rows.map(toDelivery);
  }

  async resend(userId: string, id: string, deliveryId: string): Promise<DeliveryInfo> {
    const webhook = await this.find(userId, id);
    if (!webhook.enabled) throw new ConflictException('Switch this webhook on first.');
    const row = await this.prisma.webhookDelivery.findFirst({
      where: { id: deliveryId, webhookId: id },
    });
    if (!row) throw new NotFoundException('Delivery not found.');
    if (row.status !== 'FAILED') {
      throw new ConflictException('Only failed deliveries can be sent again.');
    }
    const parsed = payloadSchema.safeParse(row.data);
    if (!parsed.success) throw new ForbiddenException(REFUSED_RESEND);
    const category = this.categoryOf(row.event, parsed.data);
    if (row.event !== PING && !webhook.events.includes(row.event)) {
      throw new ConflictException('This webhook no longer receives this event.');
    }
    if (category) {
      const allowed = await this.prisma.user.findFirst({
        where: { id: userId, ...allowsCategory(category) },
        select: { id: true },
      });
      if (!allowed) {
        throw new ForbiddenException('Your privacy settings hide this category from programs.');
      }
    }
    return toDelivery(await this.enqueue(id, row.event, parsed.data));
  }

  async publish(userId: string, { type, category, data }: AppEvent): Promise<void> {
    const webhooks = await this.prisma.webhook.findMany({
      where: {
        userId,
        enabled: true,
        events: { has: type },
        user: allowsCategory(category),
      },
      select: { id: true },
    });
    for (const { id } of webhooks) await this.enqueue(id, type, data);
  }

  /** Queues deliveries again whose job was lost, for example with the contents of Redis. */
  async requeueLost(): Promise<void> {
    const pending = await this.prisma.webhookDelivery.findMany({
      where: { status: 'PENDING', createdAt: { lt: new Date(Date.now() - 10 * 60_000) } },
      select: { id: true },
      take: 500,
    });
    for (const { id } of pending) {
      if (!(await this.jobs.exists(id))) await this.jobs.add(JOB, id, { deliveryId: id });
    }
  }

  async deleteOld(): Promise<void> {
    const oldest = new Date(Date.now() - DELIVERY_LOG_DAYS * 86_400_000);
    await this.prisma.webhookDelivery.deleteMany({ where: { createdAt: { lt: oldest } } });
  }

  private async enqueue(
    webhookId: string,
    event: string,
    data: Prisma.InputJsonObject,
  ): Promise<WebhookDelivery> {
    const row = await this.prisma.webhookDelivery.create({ data: { webhookId, event, data } });
    await this.jobs.add(JOB, row.id, { deliveryId: row.id }).catch(() => {
      this.logger.warn('A webhook delivery could not be queued and will be picked up later');
    });
    return row;
  }

  private async deliver(id: string, context: JobContext): Promise<void> {
    const row = await this.prisma.webhookDelivery.findUnique({
      where: { id },
      include: { webhook: true },
    });
    if (row?.status !== 'PENDING') return;
    if (!row.webhook.enabled) {
      return this.record(id, { status: 'FAILED', error: 'The webhook was switched off.' });
    }
    let responseStatus: number | null = null;
    let error: string;
    try {
      responseStatus = await this.send(row);
      if (responseStatus >= 200 && responseStatus < 300) {
        await this.record(id, {
          status: 'SUCCEEDED',
          attempts: { increment: 1 },
          responseStatus,
          error: null,
        });
        await this.prisma.webhook.updateMany({
          where: { id: row.webhookId },
          data: { failures: 0 },
        });
        return;
      }
      error = `The address answered with status ${responseStatus}.`;
    } catch (cause) {
      // Anything else is a bug or a lost database, which the queue retries.
      if (!(cause instanceof WebhookSendError)) throw cause;
      error = cause.message;
    }
    const attempts = row.attempts + 1;
    const final = attempts >= ATTEMPTS;
    await this.record(id, {
      status: final ? 'FAILED' : 'PENDING',
      attempts,
      responseStatus,
      error,
    });
    if (final) return this.countFailure(row.webhook);
    // With the normal delay: after 1, 5 and 25 minutes, then 2 hours.
    await context.postpone(new Date(Date.now() + this.backoffMs * 6 * 5 ** (attempts - 1)));
  }

  private send({ id, event, data, createdAt, webhook }: WebhookDelivery & { webhook: Webhook }) {
    let secret: string;
    try {
      secret = this.vault.open(webhook.secret, contextOf(webhook.id));
    } catch {
      throw new WebhookSendError('The signing secret cannot be read. Create the webhook again.');
    }
    const body = JSON.stringify({ id, type: event, createdAt: createdAt.toISOString(), data });
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
    return postWebhook(
      webhook.url,
      {
        'content-type': 'application/json',
        'user-agent': 'LiiV-Webhooks/1',
        'liiv-signature': `t=${timestamp},v1=${signature}`,
      },
      body,
      this.env.WEBHOOKS_ALLOW_LOCAL,
    );
  }

  private async countFailure({ id, userId, url }: Webhook): Promise<void> {
    await this.prisma.webhook.updateMany({ where: { id }, data: { failures: { increment: 1 } } });
    const { count } = await this.prisma.webhook.updateMany({
      where: { id, enabled: true, failures: { gte: MAX_FAILURES } },
      data: { enabled: false },
    });
    if (count === 0) return;
    await this.notifications.add(userId, {
      tone: 'PROBLEM',
      title: 'A webhook was switched off',
      detail: `${new URL(url).host} did not accept ${MAX_FAILURES} deliveries in a row.`,
      href: '/developer?tab=webhooks',
    });
  }

  /** updateMany: the row disappears when the user deletes the webhook. */
  private async record(id: string, data: Prisma.WebhookDeliveryUpdateInput): Promise<void> {
    await this.prisma.webhookDelivery.updateMany({ where: { id }, data });
  }

  private categoryOf(event: string, data: Record<string, unknown>): ActivityCategory | null {
    if (event === PING || event === 'report.created') return null;
    if (event === 'activity.created') {
      const parsed = activityCategorySchema.safeParse(data.category);
      if (!parsed.success) throw new ForbiddenException(REFUSED_RESEND);
      return parsed.data;
    }
    if (event === 'import.completed') {
      const kind = importKindSchema.safeParse(data.kind);
      if (!kind.success) throw new ForbiddenException(REFUSED_RESEND);
      const parsed = activityCategorySchema.safeParse(kind.data.toUpperCase());
      if (!parsed.success) throw new ForbiddenException(REFUSED_RESEND);
      return parsed.data;
    }
    if (event === 'sync.completed' || event === 'sync.failed') {
      const provider = integrationIdSchema.safeParse(data.provider);
      if (!provider.success) throw new ForbiddenException(REFUSED_RESEND);
      return this.connections.adapter(toProvider(provider.data)).category;
    }
    throw new ForbiddenException(REFUSED_RESEND);
  }

  private async find(userId: string, id: string): Promise<Webhook> {
    const row = await this.prisma.webhook.findFirst({ where: { id, userId } });
    if (!row) throw new NotFoundException('Webhook not found.');
    return row;
  }
}

const allowsCategory = (category?: ActivityCategory) =>
  category ? { preference: { apiCategories: { has: category } } } : undefined;

const contextOf = (id: string) => `webhook:${id}`;

const toInfo = ({ id, url, events, enabled, createdAt }: Webhook): WebhookInfo => ({
  id,
  url,
  events: z.array(webhookEventSchema).parse(events),
  enabled,
  createdAt: createdAt.toISOString(),
});

const toDelivery = (row: WebhookDelivery): DeliveryInfo => ({
  id: row.id,
  event: row.event,
  status: row.status,
  attempts: row.attempts,
  responseStatus: row.responseStatus,
  error: row.error,
  createdAt: row.createdAt.toISOString(),
});
