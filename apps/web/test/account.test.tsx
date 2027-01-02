import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PasswordSettings } from '@/features/settings/password-settings';
import { SessionList } from '@/features/settings/session-list';
import { describeUserAgent } from '@/lib/format';
import { apiError, mockApi, renderApp } from './helpers';

describe('PasswordSettings', () => {
  it('offers an email link to accounts without a password', () => {
    renderApp(<PasswordSettings />, { hasPassword: false });
    expect(screen.getByRole('button', { name: 'Email me a link' })).toBeVisible();
    expect(screen.queryByLabelText('Current password')).toBeNull();
  });
});

describe('SessionList', () => {
  const session = { createdAt: '2026-01-01T00:00:00Z', lastUsedAt: '2026-01-01T12:00:00Z' };

  it('shows times in the account timezone and protects the current session', async () => {
    mockApi(200, {
      data: [
        { ...session, id: 'a', userAgent: null, current: true },
        { ...session, id: 'b', userAgent: null, current: false },
      ],
      meta: { requestId: 'r' },
    });
    renderApp(<SessionList />);
    expect(await screen.findByText('This device')).toBeVisible();
    expect(screen.getAllByText(/13:00/)).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Sign out' })).toHaveLength(1);
  });

  it('offers a retry when loading fails', async () => {
    mockApi(500, apiError('INTERNAL_ERROR', 'Something went wrong on our side.'));
    renderApp(<SessionList />);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeVisible();
  });
});

it('labels browsers', () => {
  const edge = 'Mozilla/5.0 (Windows NT 10.0) Chrome/140 Safari/537 Edg/140';
  expect(describeUserAgent(edge)).toBe('Edge on Windows');
  expect(
    describeUserAgent(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 CriOS/120.0 Mobile/15E148 Safari/604.1',
    ),
  ).toBe('Chrome on iOS');
  expect(
    describeUserAgent(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 FxiOS/121.0 Mobile/15E148 Safari/605.1.15',
    ),
  ).toBe('Firefox on iOS');
  expect(
    describeUserAgent(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36 EdgA/120.0',
    ),
  ).toBe('Edge on Android');
  expect(
    describeUserAgent(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 EdgiOS/120.0 Mobile/15E148 Safari/605.1.15',
    ),
  ).toBe('Edge on iOS');
  expect(
    describeUserAgent(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1',
    ),
  ).toBe('Safari on iOS');
  expect(describeUserAgent('curl/8')).toBe('Unknown device');
});
