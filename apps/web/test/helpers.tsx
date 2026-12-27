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
  demoExpiresAt: null,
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

/** Answers by the first matching path prefix, without the leading `/api`. */
export function mockRoutes(routes: Record<string, unknown>) {
  const mock = vi.fn<typeof fetch>((input) => {
    const path = (input as string).replace(/^\/api/, '');
    const match = Object.keys(routes).find((prefix) => path.startsWith(prefix));
    if (!match) throw new Error(`Unexpected request: ${path}`);
    return Promise.resolve(new Response(JSON.stringify(routes[match]), { status: 200 }));
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}

export const apiError = (code: string, message: string) => ({
  error: { code, message, requestId: 'r' },
});
