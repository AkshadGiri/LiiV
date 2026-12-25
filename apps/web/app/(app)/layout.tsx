import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { AccountProvider } from '@/hooks/use-account';
import { getAccount } from '@/lib/server-api';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const account = await getAccount();
  if (!account) redirect('/login');
  return (
    <AccountProvider account={account}>
      <AppShell>{children}</AppShell>
    </AccountProvider>
  );
}
