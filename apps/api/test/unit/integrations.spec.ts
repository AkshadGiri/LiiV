import { randomBytes } from 'node:crypto';
import { parseEnv } from '../../src/config/env';
import { DEFAULT_OAUTH_ENDPOINTS } from '../../src/modules/auth/oauth/oauth.providers';
import { CredentialVault } from '../../src/modules/integrations/credential-vault';
import {
  GitLabAdapter,
  normalizeCommit,
  normalizeIssue,
  normalizeMergeRequest,
} from '../../src/modules/integrations/gitlab.adapter';
import { MissingScopeError } from '../../src/modules/integrations/integration.adapter';
import { normalizeEvent } from '../../src/modules/integrations/google-calendar.adapter';
import { ReauthRequiredError, retryTime } from '../../src/modules/integrations/provider-client';
import { TEST_ENV } from '../integration/test-env';

const vaultWith = (key: Buffer) =>
  new CredentialVault(parseEnv({ ...TEST_ENV, ENCRYPTION_KEY: key.toString('base64') }));

describe('CredentialVault', () => {
  const vault = vaultWith(randomBytes(32));

  it('returns the original value and never encrypts the same way twice', () => {
    const [first, second] = [vault.seal('tökén', 'a'), vault.seal('tökén', 'a')];
    expect(first).not.toBe(second);
    expect(first).not.toContain('tökén');
    expect(vault.open(first, 'a')).toBe('tökén');
  });

  it('refuses another owner, another key and altered data', () => {
    const sealed = vault.seal('token', 'user-1');
    expect(() => vault.open(sealed, 'user-2')).toThrow();
    expect(() => vaultWith(randomBytes(32)).open(sealed, 'user-1')).toThrow();
    const parts = sealed.split('.');
    parts[3] = Buffer.from('other').toString('base64url');
    expect(() => vault.open(parts.join('.'), 'user-1')).toThrow();
  });

  it('is unavailable without a key and rejects a short one', () => {
    expect(new CredentialVault(parseEnv({ ...TEST_ENV, ENCRYPTION_KEY: '' })).available).toBe(
      false,
    );
    expect(() => vaultWith(randomBytes(16))).toThrow(/ENCRYPTION_KEY/);
  });
});

describe('retryTime', () => {
  const now = Date.UTC(2026, 0, 1);
  const wait = (headers: Record<string, string>) =>
    (retryTime(new Headers(headers), now).getTime() - now) / 1000;

  it('prefers retry-after, then the reset time, then a minute', () => {
    const reset = String(now / 1000 + 600);
    expect(wait({ 'retry-after': '30', 'x-ratelimit-reset': reset })).toBe(30);
    expect(wait({ 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': reset })).toBe(601);
    expect(wait({ 'x-ratelimit-remaining': '12', 'x-ratelimit-reset': reset })).toBe(60);
    expect(wait({})).toBe(60);
  });
});

describe('normalizeEvent', () => {
  const now = new Date('2026-03-10T12:00:00Z');
  const event = {
    id: 'e1',
    summary: 'Review',
    start: { dateTime: '2026-03-10T10:00:00+01:00' },
    end: { dateTime: '2026-03-10T10:45:00+01:00' },
    attendees: [{ self: true, responseStatus: 'accepted' }, {}, { resource: true }],
  };

  it('counts people, not rooms', () => {
    expect(normalizeEvent(event, now)).toMatchObject({
      externalId: 'event:e1',
      type: 'MEETING',
      occurredAt: new Date('2026-03-10T09:00:00Z'),
      durationMinutes: 45,
      detail: { data: { attendeeCount: 2 } },
    });
  });

  it('turns focus time into a focus session', () => {
    const focus = { ...event, eventType: 'focusTime', attendees: undefined, summary: undefined };
    expect(normalizeEvent(focus, now)).toMatchObject({
      type: 'FOCUS_SESSION',
      title: 'Focus time',
    });
  });

  it.each([
    ['cancelled', { status: 'cancelled' }],
    ['all-day', { start: {}, end: {} }],
    ['private', { visibility: 'private' }],
    ['confidential focus time', { eventType: 'focusTime', visibility: 'confidential' }],
    ['solo', { attendees: undefined }],
    ['declined', { attendees: [{ self: true, responseStatus: 'declined' }, {}] }],
    ['unfinished', { end: { dateTime: '2026-03-10T13:00:00Z' } }],
    ['out-of-office', { eventType: 'outOfOffice' }],
  ])('skips %s events', (_name, change) => {
    expect(normalizeEvent({ ...event, ...change }, now)).toBeNull();
  });
});

describe('GitLabAdapter & normalizers', () => {
  it('requests minimal read_api scope and never alters sign-in providers', () => {
    const adapter = new GitLabAdapter(DEFAULT_OAUTH_ENDPOINTS);
    expect(adapter.id).toBe('gitlab');
    expect(adapter.oauthProvider).toBe('gitlab');
    expect(adapter.authorization()).toEqual({ scope: 'read_api' });
  });

  it('normalizes merge requests as PULL_REQUEST and commits/issues with stable externalIds', () => {
    const mr = normalizeMergeRequest({
      id: 901,
      iid: 14,
      title: 'Add cache layer',
      state: 'opened',
      web_url: 'https://gitlab.com/ada/core/-/merge_requests/14',
      created_at: '2026-03-01T10:00:00Z',
      updated_at: '2026-03-02T10:00:00Z',
      references: { full: 'ada/core!14' },
    });
    expect(mr).toMatchObject({
      externalId: 'pull:901',
      type: 'PULL_REQUEST',
      title: 'Add cache layer',
      detail: {
        table: 'coding',
        data: { repository: 'ada/core', reference: '!14', state: 'opened' },
      },
    });

    const issue = normalizeIssue({
      id: 502,
      iid: 8,
      title: 'Document deployment',
      state: 'closed',
      web_url: 'https://gitlab.com/ada/core/-/issues/8',
      created_at: '2026-03-03T12:00:00Z',
      updated_at: '2026-03-04T12:00:00Z',
      references: { full: 'ada/core#8' },
    });
    expect(issue).toMatchObject({
      externalId: 'issue:502',
      type: 'ISSUE',
      detail: {
        table: 'coding',
        data: { repository: 'ada/core', reference: '#8', state: 'closed' },
      },
    });

    const commit = normalizeCommit('ada/core', {
      id: 'abc12345',
      title: 'Fix parser',
      authored_date: '2026-03-05T08:00:00Z',
      web_url: 'https://gitlab.com/ada/core/-/commit/abc12345',
      stats: { additions: 12, deletions: 4 },
    });
    expect(commit).toMatchObject({
      externalId: 'commit:abc12345',
      type: 'COMMIT',
      title: 'Fix parser',
      detail: {
        table: 'coding',
        data: { repository: 'ada/core', reference: 'abc12345', additions: 12, deletions: 4 },
      },
    });
  });

  it('rejects missing read_api scope and revoked refresh tokens', async () => {
    const adapter = new GitLabAdapter(DEFAULT_OAUTH_ENDPOINTS);
    const originalFetch = globalThis.fetch;
    globalThis.fetch = jest.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify({ access_token: 'tok', scope: 'read_user' }), { status: 200 }),
      ),
    ) as typeof fetch;
    try {
      await expect(adapter.authenticate({ code: 'abc' })).rejects.toThrow(MissingScopeError);
    } finally {
      globalThis.fetch = originalFetch;
    }

    await expect(
      adapter.refresh({ id: 'id', secret: 'sec' }, { accessToken: 'tok' }),
    ).rejects.toThrow(ReauthRequiredError);
  });

  it('defaults GITLAB_CLIENT_ID and GITLAB_CLIENT_SECRET to undefined when empty', () => {
    const env = parseEnv({ ...TEST_ENV, GITLAB_CLIENT_ID: '', GITLAB_CLIENT_SECRET: '' });
    expect(env.GITLAB_CLIENT_ID).toBeUndefined();
    expect(env.GITLAB_CLIENT_SECRET).toBeUndefined();
  });
});
