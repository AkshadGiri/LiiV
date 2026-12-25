import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  type AuthOptions,
  displayNameSchema,
  emailSchema,
  type OAuthError,
  type OAuthProviderId,
} from '@liiv/shared';
import type { OAuthProvider } from '@prisma/client';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { createToken, hashToken } from '../../../common/tokens';
import { ENV } from '../../../config/config.module';
import type { Env } from '../../../config/env';
import { PrismaService } from '../../../database/prisma.service';
import { REDIS } from '../../../redis/redis.token';
import { AuditService } from '../../audit/audit.service';
import {
  exchangeCode,
  fetchProfile,
  OAUTH_ENDPOINTS,
  OAUTH_SCOPES,
  type OAuthEndpoints,
  type OAuthProfile,
} from './oauth.providers';

export const OAUTH_STATE_TTL_SECONDS = 600;

const DB_PROVIDER: Record<OAuthProviderId, OAuthProvider> = { google: 'GOOGLE', github: 'GITHUB' };
const pendingSchema = z.object({ provider: z.enum(['google', 'github']), verifier: z.string() });

/** An expected failure that the login page explains to the user. */
export class OAuthFlowError extends Error {
  constructor(readonly code: OAuthError) {
    super(code);
  }
}

@Injectable()
export class OAuthService {
  private readonly logger = new Logger(OAuthService.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(OAUTH_ENDPOINTS) private readonly endpoints: Record<OAuthProviderId, OAuthEndpoints>,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  options(): AuthOptions {
    return {
      google: this.credentials('google') !== null,
      github: this.credentials('github') !== null,
    };
  }

  /** Returns the provider URL and the state, which the caller also binds to the browser. */
  async begin(provider: OAuthProviderId): Promise<{ url: string; state: string }> {
    const credentials = this.credentials(provider);
    if (!credentials) throw new NotFoundException('This sign-in method is not configured.');
    const state = createToken();
    const verifier = createToken();
    await this.redis.set(
      this.stateKey(state),
      JSON.stringify({ provider, verifier }),
      'EX',
      OAUTH_STATE_TTL_SECONDS,
    );
    const url = new URL(this.endpoints[provider].authorizeUrl);
    url.search = new URLSearchParams({
      response_type: 'code',
      client_id: credentials.id,
      redirect_uri: this.redirectUri(provider),
      scope: OAUTH_SCOPES[provider],
      state,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
    }).toString();
    return { url: url.toString(), state };
  }

  /** Completes the flow and returns the user to sign in. */
  async complete(
    provider: OAuthProviderId,
    query: { code?: string; state?: string; error?: string },
    browserState: string | undefined,
  ): Promise<string> {
    const credentials = this.credentials(provider);
    if (!credentials) throw new OAuthFlowError('oauth_failed');
    // The cookie proves this browser started the flow; GETDEL makes the state single-use.
    if (!query.state || query.state !== browserState) throw new OAuthFlowError('oauth_expired');
    const stored = await this.redis.getdel(this.stateKey(query.state));
    if (!stored) throw new OAuthFlowError('oauth_expired');
    const pending = pendingSchema.parse(JSON.parse(stored));
    if (pending.provider !== provider) throw new OAuthFlowError('oauth_expired');
    if (query.error || !query.code) throw new OAuthFlowError('oauth_cancelled');

    let profile: OAuthProfile;
    try {
      const accessToken = await exchangeCode(this.endpoints[provider], {
        grant_type: 'authorization_code',
        client_id: credentials.id,
        client_secret: credentials.secret,
        code: query.code,
        redirect_uri: this.redirectUri(provider),
        code_verifier: pending.verifier,
      });
      profile = await fetchProfile(provider, this.endpoints[provider], accessToken);
    } catch (error) {
      this.logger.warn(`${provider} sign-in failed (${error instanceof Error ? error.name : ''})`);
      throw new OAuthFlowError('oauth_failed');
    }
    const userId = await this.findOrCreateUser(provider, profile);
    await this.audit.record(userId, 'auth.login', { method: provider });
    return userId;
  }

  private async findOrCreateUser(
    providerId: OAuthProviderId,
    profile: OAuthProfile,
  ): Promise<string> {
    const provider = DB_PROVIDER[providerId];
    const identity = { provider, providerAccountId: profile.accountId };
    const linked = await this.prisma.oAuthAccount.findUnique({
      where: { provider_providerAccountId: identity },
    });
    if (linked) return linked.userId;

    const email = emailSchema.safeParse(profile.verifiedEmail);
    if (!email.success) throw new OAuthFlowError('oauth_email_unverified');

    const existing = await this.prisma.user.findUnique({
      where: { email: email.data },
      include: { oauthAccounts: { where: { provider } } },
    });
    if (existing) {
      // An unverified account may have been registered by someone else with this address, and
      // linking to it would hand them the real owner's data. A password reset claims it safely.
      if (!existing.emailVerifiedAt || existing.isDemo || existing.oauthAccounts.length > 0) {
        throw new OAuthFlowError('oauth_account_exists');
      }
      await this.prisma.oAuthAccount.create({ data: { ...identity, userId: existing.id } });
      await this.audit.record(existing.id, 'auth.provider_linked', { provider: providerId });
      return existing.id;
    }

    const name = displayNameSchema.safeParse(profile.displayName.slice(0, 80));
    const user = await this.prisma.user.create({
      data: {
        email: email.data,
        emailVerifiedAt: new Date(),
        profile: {
          create: { displayName: name.data ?? 'LiiV user', avatarUrl: profile.avatarUrl },
        },
        preference: { create: {} },
        oauthAccounts: { create: identity },
      },
    });
    await this.audit.record(user.id, 'account.created', { method: providerId });
    return user.id;
  }

  private credentials(provider: OAuthProviderId): { id: string; secret: string } | null {
    const [id, secret] =
      provider === 'google'
        ? [this.env.GOOGLE_CLIENT_ID, this.env.GOOGLE_CLIENT_SECRET]
        : [this.env.GITHUB_CLIENT_ID, this.env.GITHUB_CLIENT_SECRET];
    return id && secret ? { id, secret } : null;
  }

  private redirectUri(provider: OAuthProviderId): string {
    return `${this.env.WEB_ORIGIN}/api/auth/oauth/${provider}/callback`;
  }

  private stateKey(state: string): string {
    return `oauth:state:${hashToken(state)}`;
  }
}
