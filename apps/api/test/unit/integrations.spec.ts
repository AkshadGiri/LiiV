import { randomBytes } from 'node:crypto';
import { parseEnv } from '../../src/config/env';
import { CredentialVault } from '../../src/modules/integrations/credential-vault';
import { normalizeEvent } from '../../src/modules/integrations/google-calendar.adapter';
import { retryTime } from '../../src/modules/integrations/provider-client';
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
