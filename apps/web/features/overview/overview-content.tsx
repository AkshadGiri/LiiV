'use client';

import { Circle, CircleCheck } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { PageHeader } from '@/components/ui/section';
import { useAccount } from '@/hooks/use-account';
import { VerifyEmailNotice } from './verify-email-notice';

function Step({ done, title, children }: { done: boolean; title: string; children: ReactNode }) {
  const Icon = done ? CircleCheck : Circle;
  return (
    <li className="flex gap-3 border-t px-4 py-3.5 first:border-t-0">
      <Icon
        className={
          done ? 'mt-0.5 size-4 shrink-0 text-success' : 'mt-0.5 size-4 shrink-0 text-muted'
        }
        aria-label={done ? 'Done' : 'To do'}
      />
      <div>
        <p className="font-medium">{title}</p>
        <p className="mt-0.5 text-muted">{children}</p>
      </div>
    </li>
  );
}

export function OverviewContent() {
  const { data: account } = useAccount();
  return (
    <>
      <PageHeader
        title={`Welcome, ${account.displayName}`}
        description="Your vault is ready. Finish these steps so your data lands in the right place."
      />
      {!account.emailVerified && <VerifyEmailNotice email={account.email} />}
      <ul className="rounded-lg border bg-surface">
        <Step done={account.emailVerified} title="Confirm your email">
          {account.emailVerified
            ? `${account.email} is confirmed.`
            : `Open the link we sent to ${account.email}.`}
        </Step>
        <Step done={account.timezone !== 'UTC'} title="Set your timezone">
          Days are counted in {account.timezone}.{' '}
          <Link href="/settings" className="text-accent underline underline-offset-4">
            Change timezone
          </Link>
        </Step>
      </ul>
      <section className="mt-6 rounded-lg border border-dashed px-6 py-12 text-center">
        <h2 className="font-semibold">No activity yet</h2>
        <p className="mx-auto mt-1 max-w-md text-muted">
          Recording and importing activity is not available in this version of LiiV. It will appear
          here once it is.
        </p>
      </section>
    </>
  );
}
