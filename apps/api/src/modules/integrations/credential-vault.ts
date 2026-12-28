import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ENV } from '../../config/config.module';
import type { Env } from '../../config/env';

const VERSION = 'v1';

/**
 * Encrypts provider tokens with AES-256-GCM. `context` names the owner and is authenticated, so a
 * value copied to another row in the database cannot be decrypted there.
 */
@Injectable()
export class CredentialVault {
  private readonly key: Buffer | null;

  constructor(@Inject(ENV) env: Env) {
    this.key = env.ENCRYPTION_KEY ? Buffer.from(env.ENCRYPTION_KEY, 'base64') : null;
  }

  get available(): boolean {
    return this.key !== null;
  }

  seal(plaintext: string, context: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.requireKey(), iv).setAAD(
      Buffer.from(context),
    );
    const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const parts = [iv, cipher.getAuthTag(), data].map((part) => part.toString('base64url'));
    return [VERSION, ...parts].join('.');
  }

  /** Throws if the key, the context or the value is not the original one. */
  open(sealed: string, context: string): string {
    const [version, iv, tag, data] = sealed.split('.');
    if (version !== VERSION || !iv || !tag || data === undefined) {
      throw new Error('Unknown credential format');
    }
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.requireKey(),
      Buffer.from(iv, 'base64url'),
      { authTagLength: 16 },
    )
      .setAAD(Buffer.from(context))
      .setAuthTag(Buffer.from(tag, 'base64url'));
    return (
      decipher.update(Buffer.from(data, 'base64url'), undefined, 'utf8') + decipher.final('utf8')
    );
  }

  private requireKey(): Buffer {
    if (!this.key) throw new Error('ENCRYPTION_KEY is not set');
    return this.key;
  }
}
