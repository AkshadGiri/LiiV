import {
  applyDecorators,
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOperation,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { API_RATE_LIMIT, type PublicEndpoint, readableCategories } from '@liiv/shared';
import type { Request, Response } from 'express';
import { ApiErrorDto } from '../../common/envelope';
import { RateLimitedException, RateLimitService } from '../../common/rate-limit.service';
import { requestIdOf } from '../../common/request-id';
import { Public } from '../auth/auth.guard';
import { type ApiKeyContext, ApiKeyService } from '../developer/api-key.service';
import { ApiUsageService } from '../developer/api-usage.service';

const SCOPE = 'api-scope';
const RULE = { name: 'api-key', limit: API_RATE_LIMIT, windowSeconds: 60 };

type KeyRequest = Request & { apiKey?: ApiKeyContext };

export const ApiKey = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const { apiKey } = context.switchToHttp().getRequest<KeyRequest>();
  if (!apiKey) throw new UnauthorizedException('A valid API key is required.');
  return apiKey;
});

/** Declares what a route needs. Routes without it are refused. */
export const Endpoint = (summary: string, scope: PublicEndpoint['scope']) =>
  applyDecorators(
    SetMetadata(SCOPE, scope),
    ApiOperation({ summary, description: `Permission: ${scope}` }),
  );

/** Replaces the session check with an API key check for a whole controller. */
export const PublicApi = () =>
  applyDecorators(
    Public(),
    UseGuards(ApiKeyGuard),
    ApiBearerAuth(),
    ApiUnauthorizedResponse({ type: ApiErrorDto, description: 'Missing or invalid API key' }),
    ApiForbiddenResponse({ type: ApiErrorDto, description: 'The key lacks a permission' }),
    ApiTooManyRequestsResponse({ type: ApiErrorDto, description: 'Rate limit reached' }),
  );

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly keys: ApiKeyService,
    private readonly limiter: RateLimitService,
    private readonly usage: ApiUsageService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const started = performance.now();
    const http = context.switchToHttp();
    const req = http.getRequest<KeyRequest>();
    const res = http.getResponse<Response>();

    const key = await this.keys.authenticate(req.headers.authorization);
    if (!key) {
      res.setHeader('www-authenticate', 'Bearer');
      throw new UnauthorizedException('A valid API key is required.');
    }

    const { allowed, remaining, resetSeconds } = await this.limiter.hit(RULE, key.keyId);
    res.setHeader('x-ratelimit-limit', RULE.limit);
    res.setHeader('x-ratelimit-remaining', remaining);
    res.setHeader('x-ratelimit-reset', resetSeconds);
    // Refused requests are not recorded, so a runaway client cannot fill the database.
    if (!allowed) throw new RateLimitedException(resetSeconds);

    res.once('finish', () => {
      void this.usage.record({
        apiKeyId: key.keyId,
        path: req.path.slice(0, 200),
        status: res.statusCode,
        durationMs: Math.round(performance.now() - started),
        requestId: requestIdOf(req),
      });
    });

    const scope = this.reflector.get<PublicEndpoint['scope'] | undefined>(
      SCOPE,
      context.getHandler(),
    );
    const granted =
      scope === 'any-category'
        ? readableCategories(key.scopes).length > 0
        : scope !== undefined && key.scopes.includes(scope);
    if (!granted) {
      if (
        scope === 'any-category' ? key.blocked.length > 0 : scope && key.blocked.includes(scope)
      ) {
        throw new ForbiddenException('The privacy settings of this account do not allow this.');
      }
      const needed = scope === 'any-category' ? 'at least one category' : `"${scope}"`;
      throw new ForbiddenException(`This API key needs permission for ${needed}.`);
    }
    req.apiKey = key;
    return true;
  }
}
