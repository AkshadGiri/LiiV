import { Inject, Injectable } from '@nestjs/common';
import type { SessionInfo } from '@liiv/shared';
import type { Prisma } from '@prisma/client';
import type { Request, Response } from 'express';
import { baseCookieOptions, readCookie, sessionCookieName } from '../../common/cookies';
import { createToken, hashToken } from '../../common/tokens';
import { ENV } from '../../config/config.module';
import type { Env } from '../../config/env';
import { PrismaService } from '../../database/prisma.service';

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const TOUCH_INTERVAL_MS = 5 * 60 * 1000;

export interface AuthContext {
  sessionId: string;
  userId: string;
}

@Injectable()
export class SessionService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
  ) {}

  /** Issues a fresh token on every sign-in, which also prevents session fixation. */
  async start(req: Request, res: Response, userId: string): Promise<void> {
    const token = createToken();
    const expires = new Date(Date.now() + SESSION_TTL_MS);
    await this.prisma.$transaction([
      this.prisma.session.deleteMany({ where: { userId, expiresAt: { lt: new Date() } } }),
      this.prisma.session.create({
        data: {
          userId,
          tokenHash: hashToken(token),
          userAgent: req.headers['user-agent']?.slice(0, 256),
          expiresAt: expires,
        },
      }),
    ]);
    res.cookie(sessionCookieName(this.env), token, { ...baseCookieOptions(this.env), expires });
  }

  async authenticate(req: Request): Promise<AuthContext | null> {
    const token = readCookie(req, sessionCookieName(this.env));
    if (!token) return null;
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: { select: { demoExpiresAt: true } } },
    });
    const now = Date.now();
    if (!session || session.expiresAt.getTime() <= now) return null;
    const { demoExpiresAt } = session.user;
    if (demoExpiresAt && demoExpiresAt.getTime() <= now) return null;
    if (now - session.lastUsedAt.getTime() > TOUCH_INTERVAL_MS) {
      // updateMany: the session may be revoked concurrently.
      await this.prisma.session.updateMany({
        where: { id: session.id },
        data: { lastUsedAt: new Date(now) },
      });
    }
    return { sessionId: session.id, userId: session.userId };
  }

  clearCookie(res: Response): void {
    res.clearCookie(sessionCookieName(this.env), baseCookieOptions(this.env));
  }

  async list({ userId, sessionId }: AuthContext): Promise<SessionInfo[]> {
    const sessions = await this.prisma.session.findMany({
      where: { userId, expiresAt: { gt: new Date() } },
      orderBy: { lastUsedAt: 'desc' },
    });
    return sessions.map((session) => ({
      id: session.id,
      userAgent: session.userAgent,
      createdAt: session.createdAt.toISOString(),
      lastUsedAt: session.lastUsedAt.toISOString(),
      current: session.id === sessionId,
    }));
  }

  /** Always scoped to the owner. Returns how many sessions were removed. */
  async revoke(where: Prisma.SessionWhereInput & { userId: string }): Promise<number> {
    return (await this.prisma.session.deleteMany({ where })).count;
  }
}
