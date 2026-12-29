'use client';

import { EmptyState, LoadError } from '@/components/ui/panel';
import { PageHeader } from '@/components/ui/section';
import { Skeleton } from '@/components/ui/skeleton';
import { TabView } from '@/components/ui/tabs';
import { RangePicker } from '@/features/range/range-picker';
import { useDateRange } from '@/features/range/use-date-range';
import { useUrlState } from '@/hooks/use-url-state';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Ask } from './ask';
import { FindingList, Sources } from './finding-list';
import { useInsights } from './queries';
import { WeeklyReports } from './weekly-reports';

const TABS = ['findings', 'ask', 'reports'];

export function InsightsContent() {
  const { params, update } = useUrlState();
  const tab = TABS.find((value) => value === params.get('tab')) ?? 'findings';
  return (
    <>
      <PageHeader title="Insights" description="What stands out in your own records." />
      <TabView
        label="Insights"
        value={tab}
        onChange={(value) => update({ tab: value === 'findings' ? null : value })}
        tabs={[
          { value: 'findings', label: 'Findings', content: <Findings /> },
          { value: 'ask', label: 'Ask', content: <Ask /> },
          { value: 'reports', label: 'Weekly report', content: <WeeklyReports /> },
        ]}
      />
    </>
  );
}

function Findings() {
  const { range } = useDateRange();
  const insights = useInsights(range);
  return (
    <div className="space-y-4">
      <RangePicker />
      {insights.isPending ? (
        <Skeleton className="h-80" />
      ) : insights.isError ? (
        <LoadError message={errorMessage(insights.error)} onRetry={() => void insights.refetch()} />
      ) : insights.data.findings.length === 0 ? (
        <EmptyState title="Nothing recorded in this period">
          Choose a longer period, or add records first. Links between habits need at least 14 days
          with both recorded.
        </EmptyState>
      ) : (
        <div
          className={cn('space-y-4 transition-opacity', insights.isPlaceholderData && 'opacity-60')}
        >
          <FindingList findings={insights.data.findings} />
          <Sources range={insights.data.range} sources={insights.data.sources} />
        </div>
      )}
    </div>
  );
}
