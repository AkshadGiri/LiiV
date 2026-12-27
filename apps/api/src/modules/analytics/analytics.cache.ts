import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { hashToken } from '../../common/tokens';
import { REDIS } from '../../redis/redis.token';

const ENTRY_TTL_SECONDS = 10 * 60;
/** Outlives every entry, so an expired version can never point back at old results. */
const VERSION_TTL_SECONDS = 24 * 60 * 60;

/**
 * Results are stored under a per-user version. A write replaces the version, which makes all of the
 * user's earlier entries unreachable at once; they then expire on their own.
 */
@Injectable()
export class AnalyticsCache {
  private readonly logger = new Logger(AnalyticsCache.name);

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  /** Call after the transaction that changed the data has committed. */
  async invalidate(userId: string): Promise<void> {
    try {
      await this.redis.set(this.versionKey(userId), randomUUID(), 'EX', VERSION_TTL_SECONDS);
    } catch {
      this.logger.warn('Could not invalidate analytics; results may be up to 10 minutes old');
    }
  }

  /** The cache is an optimization: if Redis is unavailable, the result is computed. */
  async remember<T>(userId: string, parts: unknown[], compute: () => Promise<T>): Promise<T> {
    let key: string | null = null;
    try {
      // Read before computing: a write during the computation leaves this entry unreachable.
      const version = (await this.redis.get(this.versionKey(userId))) ?? 'initial';
      key = `analytics:${userId}:${version}:${hashToken(JSON.stringify(parts))}`;
      const hit = await this.redis.get(key);
      if (hit !== null) return JSON.parse(hit) as T;
    } catch {
      this.logger.warn('Analytics cache is unavailable');
    }
    const result = await compute();
    if (key) {
      await this.redis
        .set(key, JSON.stringify(result), 'EX', ENTRY_TTL_SECONDS)
        .catch(() => undefined);
    }
    return result;
  }

  private versionKey(userId: string): string {
    return `analytics:version:${userId}`;
  }
}
