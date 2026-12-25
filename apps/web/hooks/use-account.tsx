'use client';

import type { Account } from '@liiv/shared';
import { useSuspenseQuery } from '@tanstack/react-query';
import { createContext, type ReactNode, useContext } from 'react';
import { api } from '@/lib/api';

export const ACCOUNT_KEY = ['account'];

const InitialAccount = createContext<Account | null>(null);

/** Carries the account loaded on the server, so the first render needs no request. */
export function AccountProvider({ account, children }: { account: Account; children: ReactNode }) {
  return <InitialAccount value={account}>{children}</InitialAccount>;
}

export function useAccount() {
  const initialData = useContext(InitialAccount) ?? undefined;
  return useSuspenseQuery({
    queryKey: ACCOUNT_KEY,
    queryFn: () => api<Account>('/account'),
    initialData,
  });
}
