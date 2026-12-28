'use client';

import { type ImportInfo, isJobActive } from '@liiv/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { LoadError } from '@/components/ui/panel';
import { Skeleton } from '@/components/ui/skeleton';
import { invalidateActivityData } from '@/features/activity/invalidate';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { KIND_LABELS } from './csv-import';
import { refreshImports, useImports } from './queries';

function describeImport({ status, imported, duplicates, invalid }: ImportInfo): string {
  if (isJobActive(status)) return 'Importing';
  if (status === 'FAILED') return 'Failed';
  const parts = [`${formatNumber(imported)} imported`];
  if (duplicates > 0) parts.push(`${formatNumber(duplicates)} already there`);
  if (invalid > 0) parts.push(`${formatNumber(invalid)} skipped`);
  return parts.join(', ');
}

export function ImportHistory({ timezone }: { timezone: string }) {
  const imports = useImports();
  if (imports.isPending) return <Skeleton className="mt-8 h-16" />;
  if (!imports.isError && imports.data.length === 0) return null;
  return (
    <div className="mt-8">
      <h3 className="mb-3 font-medium">Recent imports</h3>
      {imports.isError ? (
        <LoadError message={errorMessage(imports.error)} onRetry={() => void imports.refetch()} />
      ) : (
        <ul className="rounded-lg border bg-surface">
          {imports.data.map((entry) => (
            <ImportRow key={entry.id} entry={entry} timezone={timezone} />
          ))}
        </ul>
      )}
    </div>
  );
}

function ImportRow({ entry, timezone }: { entry: ImportInfo; timezone: string }) {
  const { id, kind, fileName, status, imported, invalid, errors, message, createdAt } = entry;
  const client = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const remove = useMutation({
    mutationFn: () => api(`/imports/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      toast.success('Import removed');
      await invalidateActivityData(client);
    },
    onError: (error) => toast.error(errorMessage(error)),
    onSettled: () => refreshImports(client),
  });
  // Rows were stored only by a successful import; others just leave the list.
  const label = imported > 0 ? 'Undo' : 'Remove';

  return (
    <li className="border-t px-4 py-3 first:border-t-0">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="font-medium break-words">{fileName}</p>
          <p className="text-xs text-muted">
            {KIND_LABELS[kind]}, {formatDateTime(createdAt, timezone)}
          </p>
          <p role="status" className={cn('mt-1', status === 'FAILED' && 'text-danger')}>
            {describeImport(entry)}
          </p>
          {message && <p className="text-xs text-muted">{message}</p>}
        </div>
        {!isJobActive(status) && !confirming && (
          <Button
            variant="ghost"
            size="sm"
            aria-label={`${label} ${fileName}`}
            onClick={() => setConfirming(true)}
          >
            {label}
          </Button>
        )}
      </div>
      {errors.length > 0 && (
        <details className="mt-2 text-xs">
          <summary className="cursor-pointer text-muted hover:text-foreground">
            Why rows were skipped
          </summary>
          <ul className="mt-2 space-y-1">
            {errors.map(({ row, message: reason }) => (
              <li key={row}>
                Row {row}: {reason}
              </li>
            ))}
          </ul>
          {invalid > errors.length && (
            <p className="mt-1 text-muted">
              And {formatNumber(invalid - errors.length)} more rows.
            </p>
          )}
        </details>
      )}
      {confirming && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p className="mr-2">
            {imported > 0
              ? `Delete the ${formatNumber(imported)} records this import added?`
              : 'Remove this import from the list?'}
          </p>
          <Button
            variant="danger"
            size="sm"
            pending={remove.isPending}
            onClick={() => remove.mutate()}
          >
            {imported > 0 ? 'Delete records' : 'Remove import'}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
            Cancel
          </Button>
        </div>
      )}
    </li>
  );
}
