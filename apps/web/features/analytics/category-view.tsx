'use client';

import type { ActivityCategory, CategoryAnalytics } from '@liiv/shared';
import { type ReactNode, useState } from 'react';
import { RankedBars } from '@/components/charts/ranked-bars';
import { TrendChart } from '@/components/charts/trend-chart';
import { EmptyState, LoadError, Panel } from '@/components/ui/panel';
import { PageHeader } from '@/components/ui/section';
import { AnalyticsSkeleton } from '@/components/ui/skeleton';
import { StatFromApi, StatGrid } from '@/components/ui/stat-grid';
import { ActivityTimeline } from '@/features/activity/activity-timeline';
import { AddActivityButton } from '@/features/activity/add-activity-dialog';
import { RangePicker } from '@/features/range/range-picker';
import { useDateRange } from '@/features/range/use-date-range';
import { errorMessage } from '@/lib/api';
import { CATEGORIES } from '@/lib/categories';
import { cn } from '@/lib/utils';
import { CATEGORY_CONFIG } from './category-config';
import { useCategoryAnalytics } from './queries';

export function CategoryView({
  category,
  children,
}: {
  category: ActivityCategory;
  children?: ReactNode;
}) {
  const { range } = useDateRange();
  const analytics = useCategoryAnalytics(category, range);
  const canAdd = category !== 'CODING';
  const add = canAdd ? <AddActivityButton category={category} /> : null;

  return (
    <>
      <PageHeader
        title={CATEGORIES[category].label}
        description={CATEGORY_CONFIG[category].description}
        actions={
          <div className="flex flex-wrap items-start gap-2">
            <RangePicker />
            {add}
          </div>
        }
      />
      <div
        className={cn('space-y-6 transition-opacity', analytics.isPlaceholderData && 'opacity-60')}
      >
        {analytics.isPending ? (
          <AnalyticsSkeleton stats={3} />
        ) : analytics.isError ? (
          <LoadError
            message={errorMessage(analytics.error)}
            onRetry={() => void analytics.refetch()}
          />
        ) : analytics.data.series.every(({ count }) => count === 0) ? (
          <EmptyState chart title="Nothing recorded in this period">
            {CATEGORY_CONFIG[category].empty}
          </EmptyState>
        ) : (
          <CategoryCharts data={analytics.data} />
        )}
        {children}
        <Panel title="Records">
          <ActivityTimeline category={[category]} range={range} />
        </Panel>
      </div>
    </>
  );
}

function CategoryCharts({ data }: { data: CategoryAnalytics }) {
  const { metrics, breakdown } = CATEGORY_CONFIG[data.category];
  const { color } = CATEGORIES[data.category];
  const [selected, setSelected] = useState(0);
  const metric = metrics[selected] ?? metrics[0];

  return (
    <>
      <StatGrid className={data.stats.length === 4 ? 'lg:grid-cols-4' : 'md:grid-cols-3'}>
        {data.stats.map((stat) => (
          <StatFromApi key={stat.key} stat={stat} />
        ))}
      </StatGrid>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Panel
          title={`${metric.label} per ${data.granularity}`}
          action={
            metrics.length > 1 && (
              <div className="flex rounded-md border p-0.5 text-xs">
                {metrics.map(({ label }, index) => (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={index === selected}
                    onClick={() => setSelected(index)}
                    className={cn(
                      'rounded px-2.5 py-1 transition-colors duration-150',
                      index === selected
                        ? 'bg-accent-soft font-medium'
                        : 'text-muted hover:text-foreground',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )
          }
        >
          <TrendChart
            series={data.series}
            granularity={data.granularity}
            metric={metric}
            color={color}
          />
        </Panel>
        <Panel title={breakdown.title}>
          {data.breakdown.length > 0 ? (
            <RankedBars
              items={data.breakdown.map(({ label, value }) => ({
                label: breakdown.label?.(label) ?? label,
                value,
              }))}
              format={breakdown.format}
              color={color}
            />
          ) : (
            <p className="text-muted">No data to break down.</p>
          )}
        </Panel>
      </div>
    </>
  );
}
