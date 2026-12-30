import { Inject, Injectable, Logger } from '@nestjs/common';
import { createTransport } from 'nodemailer';
import { ENV } from '../../config/config.module';
import type { Env } from '../../config/env';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}
export interface MailTransport {
  sendMail(message: MailMessage & { from: string }): Promise<unknown>;
}

export const MAIL_TRANSPORT = Symbol('MAIL_TRANSPORT');

export function createMailTransport(env: Env): MailTransport | null {
  if (!env.SMTP_URL) return null;
  // Nodemailer ignores all other options when it gets an address, so they are added to the address.
  const url = new URL(env.SMTP_URL);
  const defaults = {
    connectionTimeout: 5_000,
    greetingTimeout: 5_000,
    socketTimeout: 10_000,
    // Refuses to send unencrypted. `?requireTLS=false` allows it for a mail server on a private network.
    requireTLS: env.NODE_ENV === 'production',
  };
  for (const [name, value] of Object.entries(defaults)) {
    if (!url.searchParams.has(name)) url.searchParams.set(name, String(value));
  }
  return createTransport(url.toString());
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(MAIL_TRANSPORT) private readonly transport: MailTransport | null,
  ) {}

  /** Links carry the token in the fragment, which browsers never send to servers or referrers. */
  async sendVerification(to: string, token: string): Promise<void> {
    await this.send({
      to,
      subject: 'Confirm your email for LiiV',
      text: `Welcome to LiiV.\n\nConfirm your email address:\n${this.env.WEB_ORIGIN}/verify-email#${token}\n\nThe link works for 24 hours. If you did not sign up, ignore this message.`,
    });
  }

  async sendPasswordReset(to: string, token: string): Promise<void> {
    await this.send({
      to,
      subject: 'Reset your LiiV password',
      text: `Choose a new password:\n${this.env.WEB_ORIGIN}/reset-password#${token}\n\nThe link works once, for 1 hour. If you did not ask for this, ignore this message; your password has not changed.`,
    });
  }

  async sendAccountDeleted(to: string): Promise<void> {
    await this.send({
      to,
      subject: 'Your LiiV account was deleted',
      text: 'Your LiiV account and all records in it were deleted, as requested in your settings. This cannot be undone.\n\nIf this was not you, someone had access to your account. Change that password anywhere else you use it.',
    });
  }

  /** Delivery problems are logged without the recipient or link and never fail the request. */
  private async send(message: MailMessage): Promise<void> {
    if (!this.transport) {
      this.logger.warn(`Mail is not configured; "${message.subject}" was not sent`);
      return;
    }
    try {
      await this.transport.sendMail({ from: this.env.MAIL_FROM, ...message });
    } catch (error) {
      const reason = error instanceof Error && 'code' in error ? String(error.code) : 'unknown';
      this.logger.error(`Could not send "${message.subject}" (${reason})`);
    }
  }
}
