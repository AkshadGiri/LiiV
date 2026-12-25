import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { LoginInput, SignupInput } from '@liiv/shared';
import type { EmailToken, EmailTokenPurpose, Prisma } from '@prisma/client';
import { isUniqueViolation } from '../../common/prisma-errors';
import { RateLimitService } from '../../common/rate-limit.service';
import { createToken, hashToken } from '../../common/tokens';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MailService } from '../mail/mail.service';
import { PasswordService } from './password.service';

const TOKEN_TTL_MS: Record<EmailTokenPurpose, number> = {
  VERIFY_EMAIL: 24 * 60 * 60 * 1000,
  RESET_PASSWORD: 60 * 60 * 1000,
};
/** Limits guessing against one account from many addresses. */
const LOGIN_PER_ACCOUNT = { name: 'login-account', limit: 10, windowSeconds: 15 * 60 };
/** Stops anyone from flooding someone else's inbox. */
const MAIL_PER_ACCOUNT = { name: 'mail-account', limit: 3, windowSeconds: 15 * 60 };

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    private readonly limiter: RateLimitService,
  ) {}

  async signup(input: SignupInput): Promise<string> {
    const passwordHash = await this.passwords.hash(input.password);
    let userId: string;
    try {
      const user = await this.prisma.user.create({
        data: {
          email: input.email,
          passwordHash,
          profile: { create: { displayName: input.displayName } },
          preference: { create: { timezone: input.timezone } },
        },
      });
      userId = user.id;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('An account with this email already exists.');
      }
      throw error;
    }
    await this.audit.record(userId, 'account.created', { method: 'password' });
    await this.mail.sendVerification(input.email, await this.issueToken(userId, 'VERIFY_EMAIL'));
    return userId;
  }

  async login(input: LoginInput): Promise<string> {
    await this.limiter.consume(LOGIN_PER_ACCOUNT, input.email);
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    const valid = await this.passwords.verify(user?.passwordHash, input.password);
    if (!user || !valid) throw new UnauthorizedException('Incorrect email or password.');
    await this.audit.record(user.id, 'auth.login', { method: 'password' });
    return user.id;
  }

  async resendVerification(userId: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.emailVerifiedAt) return;
    await this.limiter.consume(MAIL_PER_ACCOUNT, user.email);
    await this.mail.sendVerification(user.email, await this.issueToken(userId, 'VERIFY_EMAIL'));
  }

  async verifyEmail(token: string): Promise<void> {
    const userId = await this.prisma.$transaction(async (tx) => {
      const { userId } = await this.consumeToken(tx, token, 'VERIFY_EMAIL');
      await tx.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
      return userId;
    });
    await this.audit.record(userId, 'auth.email_verified');
  }

  /** The caller always gets the same answer, whether or not the account exists. */
  async requestPasswordReset(email: string): Promise<void> {
    await this.limiter.consume(MAIL_PER_ACCOUNT, email);
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.isDemo) return;
    const token = await this.issueToken(user.id, 'RESET_PASSWORD');
    // Not awaited: SMTP latency would reveal that the account exists. send() never rejects.
    void this.mail.sendPasswordReset(email, token);
  }

  /** Signs out every device, and verifies the email because the link proves control of it. */
  async resetPassword(token: string, password: string): Promise<void> {
    const passwordHash = await this.passwords.hash(password);
    const userId = await this.prisma.$transaction(async (tx) => {
      const { userId } = await this.consumeToken(tx, token, 'RESET_PASSWORD');
      const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash, emailVerifiedAt: user.emailVerifiedAt ?? new Date() },
      });
      await tx.session.deleteMany({ where: { userId } });
      return userId;
    });
    await this.audit.record(userId, 'auth.password_reset');
  }

  /** Replaces earlier tokens of the same kind, so only the newest link works. */
  private async issueToken(userId: string, purpose: EmailTokenPurpose): Promise<string> {
    const token = createToken();
    const expiresAt = new Date(Date.now() + TOKEN_TTL_MS[purpose]);
    await this.prisma.$transaction([
      this.prisma.emailToken.deleteMany({ where: { userId, purpose } }),
      this.prisma.emailToken.create({
        data: { userId, purpose, tokenHash: hashToken(token), expiresAt },
      }),
    ]);
    return token;
  }

  /** Deleting the row is atomic, so concurrent use of one link succeeds at most once. */
  private async consumeToken(
    tx: Prisma.TransactionClient,
    token: string,
    purpose: EmailTokenPurpose,
  ): Promise<EmailToken> {
    const tokenHash = hashToken(token);
    const record = await tx.emailToken.findFirst({
      where: { tokenHash, purpose, expiresAt: { gt: new Date() } },
    });
    const removed = record ? await tx.emailToken.deleteMany({ where: { id: record.id } }) : null;
    if (!record || removed?.count !== 1) {
      throw new BadRequestException('This link is invalid or has expired.');
    }
    return record;
  }
}
