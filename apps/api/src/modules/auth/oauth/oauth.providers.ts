import type { OAuthProviderId } from '@liiv/shared';
import { z } from 'zod';
import type { Env } from '../../../config/env';

export type IntegrationOAuthProviderId = OAuthProviderId | 'gitlab';

export interface OAuthProfile {
  accountId: string;
  /** Only set when the provider confirms that the user controls it. */
  verifiedEmail: string | null;
  displayName: string;
  avatarUrl: string | null;
}

export interface OAuthEndpoints {
  authorizeUrl: string;
  tokenUrl: string;
  apiUrl: string;
}

export const OAUTH_ENDPOINTS = Symbol('OAUTH_ENDPOINTS');

export const DEFAULT_OAUTH_ENDPOINTS: Record<IntegrationOAuthProviderId, OAuthEndpoints> = {
  google: {
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    apiUrl: 'https://openidconnect.googleapis.com',
  },
  github: {
    authorizeUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    apiUrl: 'https://api.github.com',
  },
  gitlab: {
    authorizeUrl: 'https://gitlab.com/oauth/authorize',
    tokenUrl: 'https://gitlab.com/oauth/token',
    apiUrl: 'https://gitlab.com/api/v4',
  },
};

export interface OAuthClient {
  id: string;
  secret: string;
}

/** The app's credentials at a provider, or null when they are not configured. */
export function oauthClient(env: Env, provider: IntegrationOAuthProviderId): OAuthClient | null {
  const [id, secret] =
    provider === 'google'
      ? [env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET]
      : provider === 'gitlab'
        ? [env.GITLAB_CLIENT_ID, env.GITLAB_CLIENT_SECRET]
        : [env.GITHUB_CLIENT_ID, env.GITHUB_CLIENT_SECRET];
  return id && secret ? { id, secret } : null;
}

export const OAUTH_SCOPES: Record<OAuthProviderId, string> = {
  google: 'openid email profile',
  github: 'read:user user:email',
};

const tokenSchema = z.object({ access_token: z.string().min(1) });
const googleUserSchema = z.object({
  sub: z.string().min(1),
  email: z.string().optional(),
  email_verified: z.boolean().optional(),
  name: z.string().optional(),
  picture: z.string().optional(),
});
const githubUserSchema = z.object({
  id: z.number(),
  login: z.string(),
  name: z.string().nullish(),
  avatar_url: z.string().nullish(),
});
const githubEmailsSchema = z.array(
  z.object({ email: z.string(), primary: z.boolean(), verified: z.boolean() }),
);

async function requestJson<T>(schema: z.ZodType<T>, url: string, init: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`Provider responded with ${response.status}`);
  return schema.parse(await response.json());
}

export async function exchangeCode(
  endpoints: OAuthEndpoints,
  params: Record<string, string>,
): Promise<string> {
  const token = await requestJson(tokenSchema, endpoints.tokenUrl, {
    method: 'POST',
    headers: { accept: 'application/json' },
    body: new URLSearchParams(params),
  });
  return token.access_token;
}

export async function fetchProfile(
  provider: OAuthProviderId,
  { apiUrl }: OAuthEndpoints,
  accessToken: string,
): Promise<OAuthProfile> {
  const headers = {
    accept: 'application/json',
    authorization: `Bearer ${accessToken}`,
    'user-agent': 'LiiV',
  };
  if (provider === 'google') {
    const user = await requestJson(googleUserSchema, `${apiUrl}/v1/userinfo`, { headers });
    return {
      accountId: user.sub,
      verifiedEmail: user.email && user.email_verified ? user.email : null,
      displayName: user.name ?? 'LiiV user',
      avatarUrl: user.picture ?? null,
    };
  }
  const [user, emails] = await Promise.all([
    requestJson(githubUserSchema, `${apiUrl}/user`, { headers }),
    requestJson(githubEmailsSchema, `${apiUrl}/user/emails`, { headers }),
  ]);
  return {
    accountId: String(user.id),
    verifiedEmail: emails.find((email) => email.primary && email.verified)?.email ?? null,
    displayName: user.name || user.login,
    avatarUrl: user.avatar_url ?? null,
  };
}
