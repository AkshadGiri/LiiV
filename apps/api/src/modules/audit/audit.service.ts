import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

export type AuditAction =
  | 'account.created'
  | 'account.updated'
  | 'account.exported'
  | 'account.deleted'
  | 'webhook.created'
  | 'webhook.deleted'
  | 'integration.connected'
  | 'integration.disconnected'
  | 'api_key.created'
  | 'api_key.rotated'
  | 'api_key.revoked'
  | 'import.created'
  | 'import.removed'
  | 'auth.login'
  | 'auth.logout'
  | 'auth.provider_linked'
  | 'auth.password_changed'
  | 'auth.password_reset'
  | 'auth.session_revoked'
  | 'auth.email_verified';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /** Audit rows outlive the account, so metadata must never contain personal data. */
  async record(
    userId: string | null,
    action: AuditAction,
    metadata: Record<string, string | number | boolean> = {},
  ): Promise<void> {
    await this.prisma.auditLog.create({ data: { userId, action, metadata } });
  }
}
