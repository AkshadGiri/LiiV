import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { OverviewContent } from '@/features/overview/overview-content';
import { PasswordSettings } from '@/features/settings/password-settings';
import { SessionList } from '@/features/settings/session-list';
import { describeUserAgent } from '@/lib/format';
import { apiError, mockApi, renderApp } from './helpers';

describe('OverviewContent', () => {
  it('asks to confirm the email only when needed', () => {
    const { unmount } = renderApp(<OverviewContent />);
    expect(screen.queryByRole('button', { name: 'Resend link' })).toBeNull();
    unmount();
    renderApp(<OverviewContent />, { emailVerified: false });
    expect(screen.getByRole('button', { name: 'Resend link' })).toBeVisible();
  });
});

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
  expect(describeUserAgent('curl/8')).toBe('Unknown device');
});
