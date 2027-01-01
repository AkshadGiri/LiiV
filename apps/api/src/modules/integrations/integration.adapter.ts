import type { ActivityCategory, IntegrationId } from '@liiv/shared';
import { z } from 'zod';
import type { ActivityRecord } from '../activities/activity.records';
import type { IntegrationOAuthProviderId, OAuthClient } from '../auth/oauth/oauth.providers';

export const DAY_MS = 86_400_000;
/** How far back the first sync goes. Matches the longest range the dashboards show. */
export const BACKFILL_DAYS = 366;

export const credentialsSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string().optional(),
  /** Milliseconds since the epoch. Missing when the token does not expire. */
  expiresAt: z.number().optional(),
});
export type Credentials = z.infer<typeof credentialsSchema>;

export interface ConnectedAccount {
  credentials: Credentials;
  accountId: string;
  accountLabel: string;
}

export interface FetchContext {
  accessToken: string;
  /** Start of the last successful sync, or null for the first one. */
  cursor: Date | null;
  now: Date;
}

export interface Batch {
  records: ActivityRecord[];
  /** Set when the batch is everything the provider has in this period. */
  completeWithin?: { from: Date; to: Date };
}

/** The user approved the connection without the access it needs. */
export class MissingScopeError extends Error {}

/**
 * Everything that differs between providers. Connecting, scheduling, storage, retries and status
 * are shared and live in the services.
 */
export interface IntegrationAdapter {
  readonly id: IntegrationId;
  readonly name: string;
  /** What its records are about. */
  readonly category: ActivityCategory;
  /** The OAuth app whose credentials are used. */
  readonly oauthProvider: IntegrationOAuthProviderId;
  /** Provider-specific parameters of the consent page, including the scope. */
  authorization(options: { includePrivate: boolean }): Record<string, string>;
  /** Exchanges the code and identifies the account. */
  authenticate(form: Record<string, string>): Promise<ConnectedAccount>;
  /** Exchanges a refresh token. Only for providers whose tokens expire. */
  refresh?(client: OAuthClient, credentials: Credentials): Promise<Credentials>;
  /** Yields normalized records. Repeating a call must yield the same external IDs. */
  fetchData(context: FetchContext): AsyncGenerator<Batch>;
  /** Withdraws the access at the provider. Returns its answer, which can be a refusal. */
  disconnect(client: OAuthClient, credentials: Credentials): Promise<Response>;
}

export interface IntegrationEndpoints {
  googleCalendar: string;
  googleRevoke: string;
}
export const INTEGRATION_ENDPOINTS = Symbol('INTEGRATION_ENDPOINTS');
export const DEFAULT_INTEGRATION_ENDPOINTS: IntegrationEndpoints = {
  googleCalendar: 'https://www.googleapis.com/calendar/v3',
  googleRevoke: 'https://oauth2.googleapis.com/revoke',
};
