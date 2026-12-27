'use client';

import { FlaskConical } from 'lucide-react';
import { useAccount } from '@/hooks/use-account';
import { formatDateTime } from '@/lib/format';

export function DemoBanner() {
  const { data: account } = useAccount();
  if (!account.demoExpiresAt) return null;
  return (
    <div role="status" className="flex items-center gap-2 bg-accent-soft px-4 py-2 text-xs md:px-8">
      <FlaskConical className="size-4 shrink-0 text-accent" aria-hidden />
      <p>
        <strong className="font-semibold">Demo workspace.</strong> Its records are simulated, and it
        expires on {formatDateTime(account.demoExpiresAt, account.timezone)}.
      </p>
    </div>
  );
}
