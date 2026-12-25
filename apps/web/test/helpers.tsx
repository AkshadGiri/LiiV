import type { Account } from '@liiv/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { AccountProvider } from '@/hooks/use-account';

export const account: Account = {
  id: '1',
  email: 'ada@example.test',
  emailVerified: true,
  hasPassword: true,
  linkedProviders: [],
  displayName: 'Ada',
  avatarUrl: null,
  timezone: 'Europe/Paris',
  createdAt: '2026-01-01T00:00:00.000Z',
};

export function renderApp(ui: ReactNode, overrides: Partial<Account> = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AccountProvider account={{ ...account, ...overrides }}>{ui}</AccountProvider>
    </QueryClientProvider>,
  );
}

/** Replaces fetch with one canned response and returns the mock. */
export function mockApi(status: number, body: unknown) {
  const mock = vi.fn<typeof fetch>(() =>
    Promise.resolve(new Response(JSON.stringify(body), { status })),
  );
  vi.stubGlobal('fetch', mock);
  return mock;
}

export const apiError = (code: string, message: string) => ({
  error: { code, message, requestId: 'r' },
});
