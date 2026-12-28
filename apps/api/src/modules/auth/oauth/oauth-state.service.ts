import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { createToken, hashToken } from '../../../common/tokens';
import { REDIS } from '../../../redis/redis.token';

export const OAUTH_STATE_TTL_SECONDS = 600;

const storedSchema = z.object({ purpose: z.string(), verifier: z.string(), data: z.unknown() });

/** Single-use state and PKCE for every redirect to a provider. */
@Injectable()
export class OAuthStateService {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  /** The caller must also bind `state` to the browser with a cookie. */
  async issue(
    purpose: string,
    data: unknown = null,
  ): Promise<{ state: string; challenge: string }> {
    const state = createToken();
    const verifier = createToken();
    await this.redis.set(
      this.key(state),
      JSON.stringify({ purpose, verifier, data }),
      'EX',
      OAUTH_STATE_TTL_SECONDS,
    );
    return { state, challenge: createHash('sha256').update(verifier).digest('base64url') };
  }

  /** Returns null when the state is unknown, used, expired or from another browser or purpose. */
  async consume(
    purpose: string,
    state: string | undefined,
    browserState: string | undefined,
  ): Promise<{ verifier: string; data: unknown } | null> {
    // The cookie proves this browser started the flow; GETDEL makes the state single-use.
    if (!state || state !== browserState) return null;
    const raw = await this.redis.getdel(this.key(state));
    if (!raw) return null;
    const stored = storedSchema.parse(JSON.parse(raw));
    return stored.purpose === purpose ? stored : null;
  }

  private key(state: string): string {
    return `oauth:state:${hashToken(state)}`;
  }
}
