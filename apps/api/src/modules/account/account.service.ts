import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Account, ChangePasswordInput, UpdateAccountInput } from '@liiv/shared';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PasswordService } from '../auth/password.service';
import { type AuthContext, SessionService } from '../auth/session.service';

@Injectable()
export class AccountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
  ) {}

  async get(userId: string): Promise<Account> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { profile: true, preference: true, oauthAccounts: true },
    });
    return {
      id: user.id,
      email: user.email,
      emailVerified: user.emailVerifiedAt !== null,
      hasPassword: user.passwordHash !== null,
      linkedProviders: user.oauthAccounts.map(({ provider }) =>
        provider === 'GOOGLE' ? 'google' : 'github',
      ),
      displayName: user.profile?.displayName ?? '',
      avatarUrl: user.profile?.avatarUrl ?? null,
      timezone: user.preference?.timezone ?? 'UTC',
      createdAt: user.createdAt.toISOString(),
    };
  }

  async update(userId: string, { displayName, timezone }: UpdateAccountInput): Promise<Account> {
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        profile: displayName ? { update: { displayName } } : undefined,
        preference: timezone ? { update: { timezone } } : undefined,
      },
    });
    await this.audit.record(userId, 'account.updated');
    return this.get(userId);
  }

  /** Keeps this session and signs out every other one. */
  async changePassword(auth: AuthContext, input: ChangePasswordInput): Promise<void> {
    const { userId, sessionId } = auth;
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await this.passwords.verify(user.passwordHash, input.currentPassword))) {
      throw new BadRequestException('Your current password is incorrect.');
    }
    const passwordHash = await this.passwords.hash(input.newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
      this.prisma.session.deleteMany({ where: { userId, id: { not: sessionId } } }),
      this.prisma.emailToken.deleteMany({ where: { userId, purpose: 'RESET_PASSWORD' } }),
    ]);
    await this.audit.record(userId, 'auth.password_changed');
  }

  async revokeSession(userId: string, id: string): Promise<void> {
    if ((await this.sessions.revoke({ userId, id })) === 0) {
      throw new NotFoundException('Session not found.');
    }
    await this.audit.record(userId, 'auth.session_revoked');
  }
}
