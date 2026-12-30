'use client';

import type { IntegrationInfo } from '@liiv/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { invalidateActivityData } from '@/features/activity/invalidate';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PROVIDERS } from './providers';
import { isSyncing, refreshIntegrations } from './queries';
import { RunHistory } from './run-history';

type Connection = NonNullable<IntegrationInfo['connection']>;

export function IntegrationCard({
  integration,
  timezone,
  canConnect,
}: {
  integration: IntegrationInfo;
  timezone: string;
  canConnect: boolean;
}) {
  const { id, available, connection } = integration;
  const { name, icon: Icon, imports } = PROVIDERS[id];
  return (
    <li className="rounded-lg border bg-surface p-5 shadow-panel sm:p-6">
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <h3 className="font-semibold">{name}</h3>
            <Status integration={integration} />
          </div>
          <p className="mt-1 text-muted">{imports}</p>
        </div>
      </div>
      <div className="mt-4 space-y-4 empty:hidden">
        {connection ? (
          <Connected integration={integration} connection={connection} timezone={timezone} />
        ) : !available ? (
          <p className="text-muted">
            {name} is not set up on this LiiV server. Its operator needs to add credentials and an
            encryption key.
          </p>
        ) : (
          canConnect && <Connect id={id} />
        )}
      </div>
    </li>
  );
}

function Status({ integration }: { integration: IntegrationInfo }) {
  const { available, connection } = integration;
  const [label, dot] = !connection
    ? [available ? 'Not connected' : 'Not set up', 'bg-muted']
    : connection.status === 'NEEDS_REAUTH'
      ? ['Reconnect needed', 'bg-danger']
      : isSyncing(integration)
        ? ['Syncing', 'bg-accent']
        : connection.latestRun?.status === 'FAILED'
          ? ['Last sync failed', 'bg-danger']
          : ['Connected', 'bg-success'];
  return (
    <span className="flex items-center gap-2 text-xs text-muted" role="status">
      <span className={cn('size-2 rounded-full', dot)} aria-hidden />
      {label}
    </span>
  );
}

function Connect({ id, reconnect }: { id: IntegrationInfo['id']; reconnect?: Connection }) {
  const [includePrivate, setIncludePrivate] = useState(reconnect?.includesPrivate ?? false);
  const { name, access } = PROVIDERS[id];
  return (
    <div className="space-y-3">
      {!reconnect && <p className="text-xs text-muted">{access}</p>}
      {id === 'github' && (
        <label className="flex items-start gap-2.5">
          <input
            type="checkbox"
            className="mt-1 accent-accent"
            checked={includePrivate}
            onChange={(event) => setIncludePrivate(event.target.checked)}
          />
          <span>
            Include private repositories
            <span className="block text-xs text-muted">
              GitHub has no read-only option for this, so its consent page also mentions write
              access. LiiV only reads.
            </span>
          </span>
        </label>
      )}
      {/* A full navigation, because the API redirects to the provider. */}
      <a
        href={`/api/integrations/${id}/connect${includePrivate ? '?private=true' : ''}`}
        className={buttonVariants({ size: 'sm' })}
      >
        {reconnect ? 'Reconnect' : 'Connect'} {name}
      </a>
    </div>
  );
}

function Connected({
  integration,
  connection,
  timezone,
}: {
  integration: IntegrationInfo;
  connection: Connection;
  timezone: string;
}) {
  const { id, available } = integration;
  const { accountLabel, status, includesPrivate, lastSyncedAt, nextSyncAt, latestRun, recent } =
    connection;
  const finished = recent.succeeded + recent.failed;
  const client = useQueryClient();
  const syncing = isSyncing(integration);
  const [confirming, setConfirming] = useState(false);
  const sync = useMutation({
    mutationFn: () => api(`/integrations/${id}/sync`, { method: 'POST' }),
    onError: (error) => toast.error(errorMessage(error)),
    onSettled: () => refreshIntegrations(client),
  });
  const when = (iso: string | null, missing: string) =>
    iso ? formatDateTime(iso, timezone) : missing;
  const active = status === 'ACTIVE';

  return (
    <>
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
        <Fact label="Account">
          {accountLabel}
          {includesPrivate && <span className="block text-xs text-muted">Private included</span>}
        </Fact>
        <Fact label="Last synced">{when(lastSyncedAt, 'Not yet')}</Fact>
        <Fact label="Next sync">{active ? when(nextSyncAt, 'Not planned') : 'Paused'}</Fact>
        <Fact label="Last 30 days">
          {finished === 0
            ? 'No finished syncs'
            : `${formatNumber(recent.succeeded)} of ${formatNumber(finished)} syncs worked`}
        </Fact>
      </dl>
      {latestRun?.message && (
        <Notice tone={syncing ? 'warning' : 'danger'}>{latestRun.message}</Notice>
      )}
      {!active && available && <Connect id={id} reconnect={connection} />}
      <div className="flex flex-wrap items-center gap-2">
        {active && (
          <Button
            variant="secondary"
            size="sm"
            pending={sync.isPending || syncing}
            onClick={() => sync.mutate()}
          >
            {!sync.isPending && !syncing && <RefreshCw aria-hidden />}
            {syncing ? 'Syncing' : 'Sync now'}
          </Button>
        )}
        {!confirming && (
          <Button variant="danger" size="sm" onClick={() => setConfirming(true)}>
            Disconnect
          </Button>
        )}
      </div>
      {confirming && <DisconnectForm id={id} onClose={() => setConfirming(false)} />}
      <RunHistory id={id} timezone={timezone} />
    </>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 break-words">{children}</dd>
    </div>
  );
}

function DisconnectForm({ id, onClose }: { id: IntegrationInfo['id']; onClose: () => void }) {
  const { name } = PROVIDERS[id];
  const client = useQueryClient();
  const [deleteRecords, setDeleteRecords] = useState(false);
  const disconnect = useMutation({
    mutationFn: () =>
      api(`/integrations/${id}?deleteRecords=${deleteRecords}`, { method: 'DELETE' }),
    onSuccess: async () => {
      toast.success(`${name} disconnected`);
      if (deleteRecords) await invalidateActivityData(client);
    },
    onError: (error) => toast.error(errorMessage(error)),
    onSettled: () => refreshIntegrations(client),
  });
  return (
    <div
      role="group"
      aria-label={`Disconnect ${name}`}
      className="space-y-3 rounded-md border bg-surface-muted p-4"
    >
      <p>LiiV will delete its access to this account and stop syncing.</p>
      <label className="flex items-center gap-2.5">
        <input
          type="checkbox"
          className="accent-accent"
          checked={deleteRecords}
          onChange={(event) => setDeleteRecords(event.target.checked)}
        />
        Also delete the records imported from {name}
      </label>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="danger"
          size="sm"
          pending={disconnect.isPending}
          onClick={() => disconnect.mutate()}
        >
          {deleteRecords ? 'Disconnect and delete records' : 'Disconnect and keep records'}
        </Button>
        <Button variant="ghost" size="sm" disabled={disconnect.isPending} onClick={onClose}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
