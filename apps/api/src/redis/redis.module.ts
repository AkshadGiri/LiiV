import { Global, Inject, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';

export const REDIS = Symbol('REDIS');

function createRedis(env: Env): Redis {
  const logger = new Logger('Redis');
  const client = new Redis(env.REDIS_URL, {
    // Fail requests quickly during an outage instead of queueing them indefinitely.
    maxRetriesPerRequest: 1,
    connectTimeout: 5_000,
  });
  client.on('error', (error: Error) => logger.error(`Connection error: ${error.message}`));
  return client;
}

@Global()
@Module({
  providers: [{ provide: REDIS, useFactory: createRedis, inject: [ENV] }],
  exports: [REDIS],
})
export class RedisModule implements OnModuleDestroy {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  onModuleDestroy(): void {
    this.redis.disconnect();
  }
}
