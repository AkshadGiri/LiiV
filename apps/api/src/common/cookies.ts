import type { CookieOptions, Request } from 'express';
import type { Env } from '../config/env';

export function isSecure(env: Env): boolean {
  return env.WEB_ORIGIN.startsWith('https://');
}

/** `__Host-` makes browsers reject the cookie unless it is Secure and host-only. */
export function sessionCookieName(env: Env): string {
  return isSecure(env) ? '__Host-liiv_session' : 'liiv_session';
}

export function baseCookieOptions(env: Env): CookieOptions {
  return { httpOnly: true, sameSite: 'lax', secure: isSecure(env), path: '/' };
}

export function readCookie(req: Request, name: string): string | undefined {
  const value = (req.cookies as Record<string, unknown> | undefined)?.[name];
  return typeof value === 'string' ? value : undefined;
}
