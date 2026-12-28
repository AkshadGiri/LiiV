'use client';

import {
  API_RATE_LIMIT,
  type ApiKeyInfo,
  MAX_API_KEYS,
  type NewApiKey,
  REQUEST_LOG_DAYS,
  SCOPE_LABELS,
} from '@liiv/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { EmptyState, LoadError } from '@/components/ui/panel';
import { Skeleton } from '@/components/ui/skeleton';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime, formatNumber } from '@/lib/format';
import { CreateKeyButton } from './create-key-dialog';
import { refreshDeveloper, useApiKeys } from './queries';

interface Props {
  timezone: string;
  onSecret: (key: NewApiKey) => void;
}

export function ApiKeys({ timezone, onSecret }: Props) {
  const keys = useApiKeys();
  if (keys.isPending) return <Skeleton className="h-48" />;
  if (keys.isError) {
    return <LoadError message={errorMessage(keys.error)} onRetry={() => void keys.refetch()} />;
  }
  if (keys.data.length === 0) {
    return (
      <EmptyState title="No API keys yet" action={<CreateKeyButton onSecret={onSecret} />}>
        A key lets a program read the categories you choose. It can never change or delete anything.
      </EmptyState>
    );
  }
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-xl text-muted">
          Keys only read data. Each can make {API_RATE_LIMIT} requests per minute.
        </p>
        {keys.data.length < MAX_API_KEYS ? (
          <CreateKeyButton onSecret={onSecret} />
        ) : (
          <p>You have reached the limit of {MAX_API_KEYS} keys.</p>
        )}
      </div>
      <ul className="rounded-lg border bg-surface">
        {keys.data.map((key) => (
          <KeyRow key={key.id} info={key} timezone={timezone} onSecret={onSecret} />
        ))}
      </ul>
    </>
  );
}

type Action = 'rotate' | 'revoke';
const CONFIRM: Record<Action, { question: string; button: string }> = {
  rotate: {
    question: 'Replace the key? Programs that use the current one stop working right away.',
    button: 'Rotate key',
  },
  revoke: {
    question: 'Revoke the key? Programs that use it stop working right away.',
    button: 'Revoke key',
  },
};

function KeyRow({ info, timezone, onSecret }: Props & { info: ApiKeyInfo }) {
  const { id, name, preview, scopes, createdAt, lastUsedAt, expiresAt, requestCount } = info;
  const client = useQueryClient();
  const [confirming, setConfirming] = useState<Action | null>(null);
  const onError = (error: Error) => {
    toast.error(errorMessage(error));
  };
  const onSettled = () => refreshDeveloper(client);
  const rotate = useMutation({
    mutationFn: () => api<NewApiKey>(`/developer/keys/${id}/rotate`, { method: 'POST' }),
    onSuccess: (key) => {
      setConfirming(null);
      onSecret(key);
    },
    onError,
    onSettled,
  });
  const revoke = useMutation({
    mutationFn: () => api(`/developer/keys/${id}`, { method: 'DELETE' }),
    onSuccess: () => toast.success(`“${name}” was revoked`),
    onError,
    onSettled,
  });
  const expired = expiresAt !== null && new Date(expiresAt) <= new Date();
  const day = (iso: string) => formatDateTime(iso, timezone);

  return (
    <li className="border-t p-4 first:border-t-0">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <p className="font-medium break-words">
            {name}
            {expired && <span className="ml-2 text-xs text-danger">Expired</span>}
          </p>
          <code className="text-xs text-muted">{preview}…</code>
        </div>
        <div className="flex gap-1">
          {/* An expired key keeps its expiry date, so a new secret would not work either. */}
          {!expired && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Rotate ${name}`}
              onClick={() => setConfirming('rotate')}
            >
              Rotate
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Revoke ${name}`}
            onClick={() => setConfirming('revoke')}
          >
            Revoke
          </Button>
        </div>
      </div>
      <ul aria-label="Permissions" className="mt-3 flex flex-wrap gap-1.5">
        {scopes.map((scope) => (
          <li key={scope} className="rounded bg-surface-muted px-2 py-0.5 text-xs">
            {SCOPE_LABELS[scope]}
          </li>
        ))}
      </ul>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-4">
        <Fact label="Created" value={day(createdAt)} />
        <Fact label="Last used" value={lastUsedAt ? day(lastUsedAt) : 'Never'} />
        <Fact
          label={expired ? 'Expired' : 'Expires'}
          value={expiresAt ? day(expiresAt) : 'Never'}
        />
        <Fact label={`Requests, ${REQUEST_LOG_DAYS} days`} value={formatNumber(requestCount)} />
      </dl>
      {confirming && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-3">
          <p className="mr-2">{CONFIRM[confirming].question}</p>
          <Button
            variant="danger"
            size="sm"
            pending={rotate.isPending || revoke.isPending}
            onClick={() => (confirming === 'rotate' ? rotate : revoke).mutate()}
          >
            {CONFIRM[confirming].button}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setConfirming(null)}>
            Cancel
          </Button>
        </div>
      )}
    </li>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="mt-0.5 tabular-nums">{value}</dd>
    </div>
  );
}
