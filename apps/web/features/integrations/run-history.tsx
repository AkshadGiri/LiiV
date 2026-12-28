'use client';

import { isJobActive, type SyncRunInfo } from '@liiv/shared';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';
import { LoadError } from '@/components/ui/panel';
import { Skeleton } from '@/components/ui/skeleton';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { runsKey } from './queries';

const TRIGGERS = { CONNECT: 'After connecting', MANUAL: 'Started by you', SCHEDULED: 'Scheduled' };

function describeRun({ status, created, updated, deleted }: SyncRunInfo): string {
  if (isJobActive(status)) return 'In progress';
  if (status === 'FAILED') return 'Failed';
  const parts = [
    [created, 'new'],
    [updated, 'updated'],
    [deleted, 'removed'],
  ] as const;
  const changes = parts.filter(([count]) => count > 0);
  if (changes.length === 0) return 'No changes';
  return changes.map(([count, label]) => `${formatNumber(count)} ${label}`).join(', ');
}

export function RunHistory({ id, timezone }: { id: string; timezone: string }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className="border-t pt-3">
      <button
        type="button"
        className="flex items-center gap-1.5 text-xs text-muted hover:text-foreground"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
      >
        <ChevronDown
          className={cn('size-3.5 transition-transform', !open && '-rotate-90')}
          aria-hidden
        />
        Sync history
      </button>
      <div id={panelId} hidden={!open} className="mt-3">
        {open && <Runs id={id} timezone={timezone} />}
      </div>
    </div>
  );
}

function Runs({ id, timezone }: { id: string; timezone: string }) {
  const runs = useQuery({
    queryKey: runsKey(id),
    queryFn: () => api<SyncRunInfo[]>(`/integrations/${id}/runs`),
    // New runs start in the background, so what is shown must not outlive a sync.
    staleTime: 0,
  });
  if (runs.isPending) return <Skeleton className="h-16" />;
  if (runs.isError) {
    return <LoadError message={errorMessage(runs.error)} onRetry={() => void runs.refetch()} />;
  }
  if (runs.data.length === 0) return <p className="text-muted">No syncs yet.</p>;
  return (
    <ul className="divide-y">
      {runs.data.map((run) => (
        <li key={run.id} className="flex flex-wrap justify-between gap-x-4 py-2 first:pt-0">
          <span>
            {formatDateTime(run.createdAt, timezone)}
            <span className="block text-xs text-muted">{TRIGGERS[run.trigger]}</span>
          </span>
          <span className={cn(run.status === 'FAILED' && 'text-danger')}>{describeRun(run)}</span>
          {run.message && <p className="w-full text-xs text-muted">{run.message}</p>}
        </li>
      ))}
    </ul>
  );
}
