import {
  HttpException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS } from '../redis/redis.token';
import { hashToken } from './tokens';

export interface RateLimitRule {
  name: string;
  limit: number;
  windowSeconds: number;
}

export class RateLimitedException extends HttpException {
  constructor(readonly retryAfterSeconds: number) {
    super('Too many requests. Please wait and try again.', 429);
  }
}

// One script, so a crash between INCR and EXPIRE cannot leave a counter without a TTL.
const HIT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return {count, redis.call('TTL', KEYS[1])}`;

/** Fixed-window counters in Redis, shared by all API instances. */
@Injectable()
export class RateLimitService {
  private readonly logger = new Logger(RateLimitService.name);

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  /** Throws when the subject is over its limit. Fails closed if Redis is unavailable. */
  async consume(rule: RateLimitRule, subject: string): Promise<void> {
    // Subjects can be emails or IPs, so they are hashed before being stored.
    const key = `rate:${rule.name}:${hashToken(subject)}`;
    let count: number;
    let ttl: number;
    try {
      [count, ttl] = (await this.redis.eval(HIT, 1, key, rule.windowSeconds)) as [number, number];
    } catch {
      this.logger.error('Rate limiter unavailable; rejecting request');
      throw new ServiceUnavailableException('Please try again shortly.');
    }
    if (count > rule.limit) throw new RateLimitedException(Math.max(ttl, 1));
  }
}
