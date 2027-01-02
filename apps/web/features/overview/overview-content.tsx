'use client';

import { ACTIVITY_CATEGORIES, type ActivityItem, type Overview } from '@liiv/shared';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { ActivityChart } from '@/components/charts/activity-chart';
import { CategoryIcon } from '@/components/ui/category-icon';
import { EmptyState, LoadError, Panel } from '@/components/ui/panel';
import { PageHeader } from '@/components/ui/section';
import { AnalyticsSkeleton, Skeleton } from '@/components/ui/skeleton';
import { Comparison, StatCell, StatFromApi, StatGrid } from '@/components/ui/stat-grid';
import { ActivityRow } from '@/features/activity/activity-row';
import { AddActivityButton } from '@/features/activity/add-activity-dialog';
import { useOverview } from '@/features/analytics/queries';
import { GoalsSection } from '@/features/goals/goals-section';
import { ConnectedSources } from '@/features/integrations/connected-sources';
import { RangePicker } from '@/features/range/range-picker';
import { useDateRange } from '@/features/range/use-date-range';
import { useAccount } from '@/hooks/use-account';
import { apiPage, errorMessage } from '@/lib/api';
import { CATEGORIES } from '@/lib/categories';
import { formatNumber } from '@/lib/format';
import { STATS } from '@/lib/stats';
import { cn } from '@/lib/utils';
import { VerifyEmailNotice } from './verify-email-notice';

export function OverviewContent() {
  const { data: account } = useAccount();
  const { range } = useDateRange();
  const overview = useOverview(range);

  return (
    <>
      <PageHeader
        title="Overview"
        description="How your days add up."
        actions={
          <div className="flex flex-wrap items-start gap-2">
            <RangePicker />
            <AddActivityButton />
          </div>
        }
      />
      {!account.emailVerified && <VerifyEmailNotice email={account.email} />}
      <div
        className={cn('space-y-6 transition-opacity', overview.isPlaceholderData && 'opacity-60')}
      >
        {overview.isPending ? (
          <AnalyticsSkeleton stats={ACTIVITY_CATEGORIES.length} />
        ) : overview.isError ? (
          <LoadError
            message={errorMessage(overview.error)}
            onRetry={() => void overview.refetch()}
          />
        ) : overview.data.totalActivities.value === 0 ? (
          <EmptyState chart title="Nothing recorded in this period">
            Add an entry, choose a longer period, or bring in records from{' '}
            <Link href="/integrations" className="text-accent hover:underline">
              integrations
            </Link>
            .
          </EmptyState>
        ) : (
          <OverviewCharts data={overview.data} />
        )}
        <GoalsSection />
        <RecentActivity timezone={account.timezone} />
        <ConnectedSources />
      </div>
    </>
  );
}

function OverviewCharts({ data }: { data: Overview }) {
  const { totalActivities, consistency } = data;
  const days = (count: number) => `${formatNumber(count)} ${count === 1 ? 'day' : 'days'}`;
  return (
    <>
      <StatGrid className="sm:grid-cols-3 xl:grid-cols-5">
        {ACTIVITY_CATEGORIES.map((category, index) => {
          const stat = data.highlights[index];
          const { href } = CATEGORIES[category];
          return (
            stat && (
              <StatFromApi
                key={category}
                stat={stat}
                label={
                  <Link
                    href={href}
                    className="flex min-w-0 items-center gap-2 transition-colors duration-150 hover:text-foreground"
                  >
                    <CategoryIcon category={category} />
                    <span className="truncate">{STATS[stat.key].label}</span>
                  </Link>
                }
              />
            )
          );
        })}
      </StatGrid>
      <Panel title="Records per day">
        <ActivityChart daily={data.daily} />
      </Panel>
      <StatGrid className="lg:grid-cols-4">
        <StatCell
          label="Total records"
          value={formatNumber(totalActivities.value)}
          note={<Comparison {...totalActivities} />}
        />
        <StatCell
          label="Active days"
          value={formatNumber(consistency.activeDays)}
          note={`of ${days(consistency.totalDays)}`}
        />
        <StatCell
          label="Current streak"
          value={days(consistency.currentStreak)}
          note="Up to today, from any date"
        />
        <StatCell
          label="Longest streak"
          value={days(consistency.longestStreak)}
          note="In this period"
        />
      </StatGrid>
    </>
  );
}

function RecentActivity({ timezone }: { timezone: string }) {
  const recent = useQuery({
    queryKey: ['activities', 'recent'],
    queryFn: () => apiPage<ActivityItem>('/activities?pageSize=8'),
  });
  return (
    <Panel
      title="Recent activity"
      action={
        <Link href="/activity" className="text-xs text-accent hover:underline">
          View all
        </Link>
      }
    >
      {recent.isPending ? (
        <Skeleton className="h-40" />
      ) : recent.isError ? (
        <LoadError message={errorMessage(recent.error)} onRetry={() => void recent.refetch()} />
      ) : recent.data.items.length === 0 ? (
        <p className="text-muted">Your latest records will appear here.</p>
      ) : (
        <ul className="divide-y">
          {recent.data.items.map((activity) => (
            <ActivityRow key={activity.id} activity={activity} timezone={timezone} showDate />
          ))}
        </ul>
      )}
    </Panel>
  );
}
