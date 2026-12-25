import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { PrismaService } from '../../database/prisma.service';
import { REDIS } from '../../redis/redis.module';

export type DependencyStatus = 'up' | 'down';
export interface Readiness {
  database: DependencyStatus;
  redis: DependencyStatus;
}

const CHECK_TIMEOUT_MS = 3_000;

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async readiness(): Promise<Readiness> {
    const [database, redis] = await Promise.all([
      this.check('database', () => this.prisma.$queryRaw`SELECT 1`),
      this.check('redis', () => this.redis.ping()),
    ]);
    return { database, redis };
  }

  private async check(name: string, probe: () => Promise<unknown>): Promise<DependencyStatus> {
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        probe(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('timed out')), CHECK_TIMEOUT_MS);
        }),
      ]);
      return 'up';
    } catch (error) {
      // Driver messages can contain hostnames, so only the error class is logged.
      this.logger.warn(`${name} check failed (${error instanceof Error ? error.name : 'unknown'})`);
      return 'down';
    } finally {
      clearTimeout(timer);
    }
  }
}
