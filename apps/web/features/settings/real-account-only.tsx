'use client';

import type { ReactNode } from 'react';
import { useAccount } from '@/hooks/use-account';

/** Hides sign-in settings in demo workspaces, which nobody signs in to. */
export function RealAccountOnly({ children }: { children: ReactNode }) {
  const { data: account } = useAccount();
  return account.demoExpiresAt ? null : children;
}
