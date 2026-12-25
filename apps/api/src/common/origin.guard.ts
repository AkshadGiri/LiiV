import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';
import { readCookie, sessionCookieName } from './cookies';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF protection in addition to SameSite cookies. Browsers always send `Origin` on
 * state-changing requests, so a foreign value is rejected, and so is a missing one when the
 * request carries a session cookie.
 */
@Injectable()
export class OriginGuard implements CanActivate {
  constructor(@Inject(ENV) private readonly env: Env) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(req.method)) return true;
    const { origin } = req.headers;
    const allowed =
      origin === undefined
        ? readCookie(req, sessionCookieName(this.env)) === undefined
        : origin === this.env.WEB_ORIGIN;
    if (!allowed) throw new ForbiddenException('Cross-origin request blocked.');
    return true;
  }
}
