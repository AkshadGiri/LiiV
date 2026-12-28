import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { DelayedError, Queue, UnrecoverableError, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';

const QUEUE = 'background';
const CONCURRENCY = 5;
const ATTEMPTS = 5;
const SHUTDOWN_GRACE_MS = 10_000;

/** First retry delay. It doubles with every attempt. */
export const JOB_BACKOFF_MS = Symbol('JOB_BACKOFF_MS');

export interface JobContext {
  /** True when a failure now would be final. */
  lastAttempt: boolean;
  /** Ends this attempt and runs the job again later, without using up a retry. */
  postpone(until: Date): Promise<never>;
}
type Handler = (data: unknown, context: JobContext) => Promise<void>;

/** Fails a job at once, because trying again cannot help. */
export class PermanentJobError extends UnrecoverableError {}

/**
 * Background jobs in Redis. A job may run more than once, after a crash for example, so every
 * handler must be idempotent.
 */
@Injectable()
export class JobsService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(JobsService.name);
  private readonly handlers = new Map<string, Handler>();
  private readonly schedules: { name: string; everyMs: number }[] = [];
  private readonly connections: Redis[] = [];
  private readonly queue: Queue;
  private worker?: Worker;

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(JOB_BACKOFF_MS) backoffMs: number,
  ) {
    this.queue = new Queue(QUEUE, {
      // Requests must fail quickly when Redis is down, while the worker waits for it to return.
      connection: this.connect(1),
      prefix: env.QUEUE_PREFIX,
      defaultJobOptions: {
        attempts: ATTEMPTS,
        backoff: { type: 'exponential', delay: backoffMs, jitter: 0.3 },
        // Outcomes are stored in Postgres.
        removeOnComplete: true,
        removeOnFail: true,
      },
    });
    this.queue.on('error', () => undefined); // Already logged by the connection.
  }

  register(name: string, handler: Handler): void {
    this.handlers.set(name, handler);
  }

  /** Runs a registered job repeatedly, once per interval across all processes. */
  registerRecurring(name: string, everyMs: number, handler: Handler): void {
    this.register(name, handler);
    this.schedules.push({ name, everyMs });
  }

  /** Adding an ID that is already queued or running does nothing. */
  async add(name: string, id: string, data: object): Promise<void> {
    await this.queue.add(name, data, { jobId: id });
  }

  /** Whether the job is still waiting or running. */
  async exists(id: string): Promise<boolean> {
    return (await this.queue.getJobState(id)) !== 'unknown';
  }

  onApplicationBootstrap(): void {
    if (!this.env.RUN_WORKERS) return;
    this.worker = new Worker(
      QUEUE,
      async (job, token) => {
        const handler = this.handlers.get(job.name);
        if (!handler) throw new PermanentJobError(`No handler for "${job.name}"`);
        await handler(job.data, {
          lastAttempt: job.attemptsMade + 1 >= (job.opts.attempts ?? 1),
          postpone: async (until) => {
            await job.moveToDelayed(until.getTime(), token);
            throw new DelayedError();
          },
        });
      },
      {
        connection: this.connect(null),
        prefix: this.env.QUEUE_PREFIX,
        concurrency: CONCURRENCY,
      },
    );
    this.worker.on('error', () => undefined);
    this.worker.on('failed', (job, error) => {
      this.logger.warn(`Job ${job?.name} failed on attempt ${job?.attemptsMade}: ${error.name}`);
    });
    // Not awaited: the API must start even while Redis is down.
    void this.startSchedules();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) {
      // A job cut short here is picked up again by the next worker.
      const timer = setTimeout(() => void this.worker?.close(true), SHUTDOWN_GRACE_MS);
      await this.worker.close().catch(() => undefined);
      clearTimeout(timer);
    }
    await this.queue.close().catch(() => undefined);
    for (const connection of this.connections) connection.disconnect();
  }

  private async startSchedules(): Promise<void> {
    try {
      await this.queue.waitUntilReady();
      for (const { name, everyMs } of this.schedules) {
        await this.queue.upsertJobScheduler(name, { every: everyMs }, { name });
      }
    } catch (error) {
      this.logger.error(`Could not start schedules (${error instanceof Error ? error.name : ''})`);
    }
  }

  private connect(maxRetriesPerRequest: number | null): Redis {
    const connection = new Redis(this.env.REDIS_URL, { maxRetriesPerRequest });
    connection.on('error', (error: Error) =>
      this.logger.error(`Redis connection error: ${error.message}`),
    );
    this.connections.push(connection);
    return connection;
  }
}
