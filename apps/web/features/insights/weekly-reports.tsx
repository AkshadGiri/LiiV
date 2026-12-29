'use client';

import type { Report } from '@liiv/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { controlStyles } from '@/components/ui/field';
import { EmptyState, LoadError, Panel } from '@/components/ui/panel';
import { Skeleton } from '@/components/ui/skeleton';
import { StatFromApi, StatGrid } from '@/components/ui/stat-grid';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import { FindingList, formatRange, Sources, Writer } from './finding-list';
import { REPORTS_KEY, useReports } from './queries';

export function WeeklyReports() {
  const client = useQueryClient();
  const reports = useReports();
  const [selected, setSelected] = useState<string>();
  const create = useMutation({
    mutationFn: () => api<Report>('/insights/reports', { method: 'POST' }),
    onSuccess: async () => {
      setSelected(undefined);
      await client.invalidateQueries({ queryKey: REPORTS_KEY });
      toast.success('Report written');
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  if (reports.isPending) return <Skeleton className="h-96" />;
  if (reports.isError) {
    return (
      <LoadError message={errorMessage(reports.error)} onRetry={() => void reports.refetch()} />
    );
  }
  const report = reports.data.find(({ id }) => id === selected) ?? reports.data[0];
  if (!report) {
    return (
      <EmptyState
        title="No weekly report yet"
        action={
          <Button pending={create.isPending} onClick={() => create.mutate()}>
            Write last week’s report
          </Button>
        }
      >
        LiiV writes a report every Monday morning for weeks with records. You can also write last
        week’s report now.
      </EmptyState>
    );
  }
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <select
          aria-label="Week"
          value={report.id}
          onChange={(event) => setSelected(event.target.value)}
          className={cn(controlStyles, 'w-auto')}
        >
          {reports.data.map(({ id, range }) => (
            <option key={id} value={id}>
              {formatRange(range)}
            </option>
          ))}
        </select>
        <Button variant="secondary" pending={create.isPending} onClick={() => create.mutate()}>
          Rewrite last week
        </Button>
      </div>
      <Panel title="Summary">
        <p className="mb-3 max-w-3xl whitespace-pre-line">{report.summary}</p>
        <Sources range={report.range} sources={report.sources} />
        <Writer {...report} />
      </Panel>
      <StatGrid className="md:grid-cols-3 lg:grid-cols-5">
        {report.stats.map((stat) => (
          <StatFromApi key={stat.key} stat={stat} />
        ))}
      </StatGrid>
      <FindingList findings={report.findings} />
    </div>
  );
}
