import { CanActivate, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { type RateLimitRule, RateLimitService } from './rate-limit.service';

const RATE_LIMIT = 'rate-limit';

/** Limits a route per client IP. */
export const RateLimit = (name: string, limit: number, windowSeconds: number) =>
  SetMetadata(RATE_LIMIT, { name, limit, windowSeconds } satisfies RateLimitRule);

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly limiter: RateLimitService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rule = this.reflector.get<RateLimitRule | undefined>(RATE_LIMIT, context.getHandler());
    if (rule) {
      const req = context.switchToHttp().getRequest<Request>();
      await this.limiter.consume(rule, req.ip ?? 'unknown');
    }
    return true;
  }
}
