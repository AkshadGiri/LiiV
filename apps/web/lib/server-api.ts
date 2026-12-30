import 'server-only';
import type { Account, AuthOptions } from '@liiv/shared';
import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import { ApiError, readResponse } from './api';

async function serverApi<T>(path: string): Promise<T> {
  const [cookieStore, incoming] = await Promise.all([cookies(), headers()]);
  const forwardedFor = incoming.get('x-forwarded-for');
  const response = await fetch(
    `${process.env.API_INTERNAL_URL ?? 'http://localhost:4000'}/api${path}`,
    {
      cache: 'no-store',
      headers: {
        cookie: cookieStore.toString(),
        ...(forwardedFor ? { 'x-forwarded-for': forwardedFor } : {}),
      },
      signal: AbortSignal.timeout(10_000),
    },
  );
  return readResponse<T>(response);
}

/** The signed-in account, or null. Deduplicated within one request. */
export const getAccount = cache(async (): Promise<Account | null> => {
  try {
    return await serverApi<Account>('/account');
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
});

export const getAuthOptions = () => serverApi<AuthOptions>('/auth/options');

/** For public pages, which must also open while the API is starting or unavailable. */
export const isSignedIn = () =>
  getAccount().then(
    (account) => account !== null,
    () => false,
  );
