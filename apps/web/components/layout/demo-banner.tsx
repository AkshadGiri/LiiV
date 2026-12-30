'use client';

import { FlaskConical } from 'lucide-react';
import { useAccount } from '@/hooks/use-account';
import { useLogout } from '@/hooks/use-logout';
import { formatDateTime } from '@/lib/format';

export function DemoBanner() {
  const { data: account } = useAccount();
  const leave = useLogout('/signup');
  if (!account.demoExpiresAt) return null;
  return (
    <div className="flex items-center gap-3 border-b bg-accent-soft px-4 py-2 text-xs md:px-8">
      <FlaskConical className="size-4 shrink-0 text-accent" aria-hidden />
      <p role="status">
        <strong className="font-semibold">Demo workspace.</strong> Its records are simulated, and it
        expires on {formatDateTime(account.demoExpiresAt, account.timezone)}.
      </p>
      <button
        type="button"
        disabled={leave.isPending || leave.isSuccess}
        onClick={() => leave.mutate()}
        className="ml-auto shrink-0 font-medium text-accent underline underline-offset-4 disabled:opacity-60"
      >
        Create an account
      </button>
    </div>
  );
}
