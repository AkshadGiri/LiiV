import { createHash, randomBytes } from 'node:crypto';

/** 256 bits of randomness, safe in URLs and cookies. */
export function createToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Tokens are high-entropy, so a fast hash is enough to make a leaked database useless. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
