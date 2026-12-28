'use client';

import Link from 'next/link';
import { LoadError, Panel } from '@/components/ui/panel';
import { Skeleton } from '@/components/ui/skeleton';
import { useAccount } from '@/hooks/use-account';
import { errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PROVIDERS } from './providers';
import { isSyncing, useIntegrations } from './queries';

export function ConnectedSources() {
  const { data: account } = useAccount();
  const integrations = useIntegrations();
  const connected = integrations.data?.filter(({ connection }) => connection !== null);
  return (
    <Panel
      title="Connected sources"
      action={
        <Link href="/integrations" className="text-xs text-accent hover:underline">
          Manage
        </Link>
      }
    >
      {integrations.isPending ? (
        <Skeleton className="h-10" />
      ) : integrations.isError ? (
        <LoadError
          message={errorMessage(integrations.error)}
          onRetry={() => void integrations.refetch()}
        />
      ) : connected?.length === 0 ? (
        <p className="text-muted">
          {account.demoExpiresAt
            ? 'This demo uses sample records. With an account, you can connect GitHub and Google Calendar.'
            : 'No accounts connected yet. Connect one, or import a CSV file.'}
        </p>
      ) : (
        <ul className="divide-y">
          {connected?.map((integration) => {
            const { name, icon: Icon } = PROVIDERS[integration.id];
            const { status, lastSyncedAt, latestRun } = integration.connection!;
            const problem =
              status === 'NEEDS_REAUTH'
                ? 'Reconnect needed'
                : latestRun?.status === 'FAILED'
                  ? 'Last sync failed'
                  : null;
            return (
              <li
                key={integration.id}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 first:pt-0 last:pb-0"
              >
                <Icon className="size-4 text-muted" aria-hidden />
                <span className="font-medium">{name}</span>
                <span className={cn('ml-auto text-xs text-muted', problem && 'text-danger')}>
                  {problem ??
                    (isSyncing(integration)
                      ? 'Syncing'
                      : lastSyncedAt
                        ? `Synced ${formatDateTime(lastSyncedAt, account.timezone)}`
                        : 'Not synced yet')}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
