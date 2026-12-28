'use client';

import { type ApiUsage, REQUEST_LOG_DAYS } from '@liiv/shared';
import { RequestsChart } from '@/components/charts/requests-chart';
import { EmptyState, LoadError, Panel } from '@/components/ui/panel';
import { Skeleton } from '@/components/ui/skeleton';
import { errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useApiUsage } from './queries';

export function Usage({ timezone }: { timezone: string }) {
  const usage = useApiUsage();
  if (usage.isPending) return <Skeleton className="h-96" />;
  if (usage.isError) {
    return <LoadError message={errorMessage(usage.error)} onRetry={() => void usage.refetch()} />;
  }
  const { daily, recent } = usage.data;
  if (recent.length === 0) {
    return (
      <EmptyState title="No requests yet">
        Requests made with your API keys appear here for {REQUEST_LOG_DAYS} days.
      </EmptyState>
    );
  }
  return (
    <div className="space-y-6">
      <Panel title={`Requests, last ${REQUEST_LOG_DAYS} days`}>
        <RequestsChart daily={daily} />
      </Panel>
      <Panel title="Recent requests">
        <RequestTable recent={recent} timezone={timezone} />
      </Panel>
    </div>
  );
}

const COLUMNS = ['Time', 'Key', 'Path', 'Status', 'Duration', 'Request ID'];
const cell = 'px-2 py-2 whitespace-nowrap first:pl-0 last:pr-0';

function RequestTable({ recent, timezone }: Pick<ApiUsage, 'recent'> & { timezone: string }) {
  return (
    <div
      className="max-h-[32rem] overflow-auto text-xs"
      tabIndex={0}
      role="region"
      aria-label="Recent requests"
    >
      <table className="w-full tabular-nums">
        <thead className="sticky top-0 bg-surface text-left text-muted">
          <tr>
            {COLUMNS.map((column) => (
              <th key={column} scope="col" className={cn(cell, 'font-medium')}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {recent.map(({ id, createdAt, keyName, path, status, durationMs, requestId }) => (
            <tr key={id} className="border-t">
              <td className={cell}>{formatDateTime(createdAt, timezone)}</td>
              <td className={cn(cell, 'max-w-40 truncate')}>{keyName}</td>
              <td className={cn(cell, 'font-mono')}>{path}</td>
              <td className={cn(cell, status >= 400 && 'font-medium text-danger')}>{status}</td>
              <td className={cell}>{durationMs} ms</td>
              <td className={cn(cell, 'font-mono text-muted')}>{requestId}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
