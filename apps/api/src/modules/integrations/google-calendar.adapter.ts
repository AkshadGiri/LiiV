import { Inject, Injectable } from '@nestjs/common';
import type { OAuthProviderId } from '@liiv/shared';
import { z } from 'zod';
import type { ActivityRecord } from '../activities/activity.records';
import {
  OAUTH_ENDPOINTS,
  type OAuthClient,
  type OAuthEndpoints,
} from '../auth/oauth/oauth.providers';
import {
  BACKFILL_DAYS,
  type Batch,
  type ConnectedAccount,
  type Credentials,
  DAY_MS,
  type FetchContext,
  INTEGRATION_ENDPOINTS,
  type IntegrationAdapter,
  type IntegrationEndpoints,
  MissingScopeError,
} from './integration.adapter';
import { ProviderRejectedError, ReauthRequiredError, requestProvider } from './provider-client';

const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events.readonly';
/** Recent events are read again on every sync, to notice edits and cancellations. */
const RECHECK_DAYS = 30;

const tokenSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number(),
  refresh_token: z.string().optional(),
  scope: z.string().default(''),
});
const userSchema = z.object({ sub: z.string(), email: z.string() });
const time = z.object({ dateTime: z.string().optional() });
const eventSchema = z.object({
  id: z.string(),
  status: z.string().optional(),
  eventType: z.string().optional(),
  visibility: z.string().optional(),
  summary: z.string().optional(),
  htmlLink: z.string().optional(),
  start: time.optional(),
  end: time.optional(),
  attendees: z
    .array(
      z.object({
        self: z.boolean().optional(),
        resource: z.boolean().optional(),
        responseStatus: z.string().optional(),
      }),
    )
    .optional(),
});
type CalendarEvent = z.infer<typeof eventSchema>;
const eventsSchema = z.object({
  items: z.array(eventSchema).default([]),
  nextPageToken: z.string().optional(),
});

/** Reads meetings and focus time from the primary calendar. */
@Injectable()
export class GoogleCalendarAdapter implements IntegrationAdapter {
  readonly id = 'google_calendar';
  readonly name = 'Google Calendar';
  readonly category = 'PRODUCTIVITY';
  readonly oauthProvider = 'google';
  private readonly oauth: OAuthEndpoints;

  constructor(
    @Inject(OAUTH_ENDPOINTS) oauthEndpoints: Record<OAuthProviderId, OAuthEndpoints>,
    @Inject(INTEGRATION_ENDPOINTS) private readonly endpoints: IntegrationEndpoints,
  ) {
    this.oauth = oauthEndpoints.google;
  }

  authorization(): Record<string, string> {
    return {
      scope: `openid email ${CALENDAR_SCOPE}`,
      // Google only returns a refresh token for offline access with an explicit consent.
      access_type: 'offline',
      prompt: 'consent',
    };
  }

  async authenticate(form: Record<string, string>): Promise<ConnectedAccount> {
    const token = await this.requestToken(form);
    // People can untick the calendar on Google's consent page.
    if (!token.scope.split(' ').includes(CALENDAR_SCOPE)) throw new MissingScopeError();
    if (!token.refresh_token) throw new ProviderRejectedError('No refresh token');
    const user = await requestProvider(userSchema, `${this.oauth.apiUrl}/v1/userinfo`, {
      headers: { authorization: `Bearer ${token.access_token}` },
    });
    return {
      credentials: toCredentials(token, token.refresh_token),
      accountId: user.sub,
      accountLabel: user.email,
    };
  }

  async refresh(client: OAuthClient, { refreshToken }: Credentials): Promise<Credentials> {
    if (!refreshToken) throw new ReauthRequiredError('No refresh token');
    try {
      const token = await this.requestToken({
        grant_type: 'refresh_token',
        client_id: client.id,
        client_secret: client.secret,
        refresh_token: refreshToken,
      });
      return toCredentials(token, token.refresh_token ?? refreshToken);
    } catch (error) {
      // Google answers 400 "invalid_grant" once the user has removed the access.
      if (error instanceof ProviderRejectedError) throw new ReauthRequiredError('Refresh refused');
      throw error;
    }
  }

  async *fetchData({ accessToken, cursor, now }: FetchContext): AsyncGenerator<Batch> {
    const days = cursor ? RECHECK_DAYS : BACKFILL_DAYS;
    const from = new Date((cursor ?? now).getTime() - days * DAY_MS);
    const records: ActivityRecord[] = [];
    let pageToken: string | undefined;
    do {
      const url = new URL(`${this.endpoints.googleCalendar}/calendars/primary/events`);
      url.search = new URLSearchParams({
        timeMin: from.toISOString(),
        timeMax: now.toISOString(),
        singleEvents: 'true',
        orderBy: 'startTime',
        maxResults: '2500',
        ...(pageToken && { pageToken }),
      }).toString();
      const page = await requestProvider(eventsSchema, url, {
        headers: { authorization: `Bearer ${accessToken}` },
      });
      for (const event of page.items) {
        const record = normalizeEvent(event, now);
        if (record) records.push(record);
      }
      pageToken = page.nextPageToken;
    } while (pageToken);
    yield { records, completeWithin: { from, to: now } };
  }

  disconnect(_client: OAuthClient, credentials: Credentials): Promise<Response> {
    return fetch(this.endpoints.googleRevoke, {
      method: 'POST',
      body: new URLSearchParams({ token: credentials.refreshToken ?? credentials.accessToken }),
      signal: AbortSignal.timeout(10_000),
    });
  }

  private requestToken(form: Record<string, string>) {
    return requestProvider(tokenSchema, this.oauth.tokenUrl, {
      method: 'POST',
      body: new URLSearchParams(form),
    });
  }
}

function toCredentials(token: z.infer<typeof tokenSchema>, refreshToken: string): Credentials {
  return {
    accessToken: token.access_token,
    refreshToken,
    expiresAt: Date.now() + token.expires_in * 1000,
  };
}

/**
 * Keeps finished meetings with other people and focus time. Returns null for everything else:
 * all-day and private events, declined invitations, and events that are not over yet.
 */
export function normalizeEvent(event: CalendarEvent, now: Date): ActivityRecord | null {
  if (event.status === 'cancelled' || !event.start?.dateTime || !event.end?.dateTime) return null;
  if (event.visibility === 'private' || event.visibility === 'confidential') return null;
  const startedAt = new Date(event.start.dateTime);
  const endedAt = new Date(event.end.dateTime);
  if (endedAt > now) return null;
  const base = {
    externalId: `event:${event.id}`,
    url: event.htmlLink ?? null,
    occurredAt: startedAt,
    startedAt,
    endedAt,
    durationMinutes: Math.round((endedAt.getTime() - startedAt.getTime()) / 60_000),
  };
  if (event.eventType === 'focusTime') {
    return {
      ...base,
      type: 'FOCUS_SESSION',
      title: event.summary || 'Focus time',
      detail: { table: 'focus', data: {} },
    };
  }
  const people = (event.attendees ?? []).filter(({ resource }) => !resource);
  const declined = people.some(({ self, responseStatus }) => self && responseStatus === 'declined');
  if (people.length < 2 || declined || (event.eventType ?? 'default') !== 'default') return null;
  return {
    ...base,
    type: 'MEETING',
    title: event.summary || 'Meeting',
    detail: { table: 'productivity', data: { attendeeCount: people.length } },
  };
}
