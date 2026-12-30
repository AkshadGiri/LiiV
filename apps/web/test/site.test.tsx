import { activitySchema } from '@liiv/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';
import { DemoBanner } from '@/components/layout/demo-banner';
import { DayStrip } from '@/features/site/day-strip';
import { EXAMPLE_DAY, placement } from '@/features/site/example-day';
import { contact } from '@/lib/site';
import { proxy } from '@/proxy';
import { mockApi, renderApp } from './helpers';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

describe('example day', () => {
  it('has the shape that the public API returns', () => {
    for (const item of EXAMPLE_DAY) expect(activitySchema.strict().parse(item)).toEqual(item);
  });

  it('keeps every record within the day', () => {
    for (const item of EXAMPLE_DAY) {
      const { left, width } = placement(item);
      expect(left).toBeGreaterThanOrEqual(0);
      expect(width).toBeGreaterThanOrEqual(0);
      expect(left + width).toBeLessThanOrEqual(100);
    }
  });

  it('shows the record behind the chosen block', async () => {
    renderApp(<DayStrip />);
    const block = screen.getByRole('button', { name: /Don Quixote/ });
    await userEvent.click(block);
    expect(block).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Record as JSON')).toHaveTextContent('"pagesRead": 28');
  });
});

describe('demo banner', () => {
  it('ends the demo and opens the sign-up page', async () => {
    const fetch = mockApi(200, { data: null });
    renderApp(<DemoBanner />, { demoExpiresAt: '2026-01-02T00:00:00.000Z' });
    await userEvent.click(screen.getByRole('button', { name: 'Create an account' }));
    expect(fetch.mock.calls[0]?.[0]).toBe('/api/auth/logout');
    await vi.waitFor(() => expect(router.replace).toHaveBeenCalledWith('/signup'));
  });
});

describe('contact', () => {
  it('uses the operator’s address if there is one, and the issue tracker otherwise', () => {
    vi.stubEnv('CONTACT_EMAIL', '');
    expect(contact().href).toMatch(/^https:\/\/github\.com\/.+\/issues$/);
    vi.stubEnv('CONTACT_EMAIL', 'help@example.test');
    expect(contact()).toEqual({ label: 'help@example.test', href: 'mailto:help@example.test' });
    vi.unstubAllEnvs();
  });
});

describe('content security policy', () => {
  const policyOf = () =>
    proxy(new NextRequest('http://localhost/')).headers.get('content-security-policy') ?? '';

  it('allows only scripts with a nonce that is new for every response', () => {
    const [first, second] = [policyOf(), policyOf()];
    expect(first).toMatch(/script-src 'self' 'nonce-[\w+/=]+' 'strict-dynamic';/);
    expect(first).not.toBe(second);
    expect(first).toContain("frame-ancestors 'none'");
  });
});
