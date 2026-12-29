'use client';

import type { ActivityCategory, CategoryAnalytics, Widget, WidgetType } from '@liiv/shared';
import type { UseQueryResult } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { RankedBars } from '@/components/charts/ranked-bars';
import { TrendChart } from '@/components/charts/trend-chart';
import { LoadError } from '@/components/ui/panel';
import { Skeleton } from '@/components/ui/skeleton';
import { ActivityCalendar } from '@/features/analytics/activity-calendar';
import { CATEGORY_CONFIG } from '@/features/analytics/category-config';
import { useCategoryAnalytics } from '@/features/analytics/queries';
import { useInsights } from '@/features/insights/queries';
import { useDateRange } from '@/features/range/use-date-range';
import { errorMessage } from '@/lib/api';
import { CATEGORIES } from '@/lib/categories';
import { describeChange, STATS } from '@/lib/stats';

/** Columns of the grid that a widget takes on wide screens. */
export const WIDGET_WIDTHS: Record<WidgetType, string> = {
  stat: '',
  trend: 'sm:col-span-2',
  breakdown: 'sm:col-span-2',
  calendar: 'sm:col-span-2 lg:col-span-4',
  findings: 'sm:col-span-2 lg:col-span-4',
};

export function widgetTitle(widget: Widget): string {
  switch (widget.type) {
    case 'stat':
      return STATS[widget.stat].label;
    case 'trend':
      return `${CATEGORY_CONFIG[widget.category].metrics[0].label} over time`;
    case 'breakdown':
      return CATEGORY_CONFIG[widget.category].breakdown.title;
    case 'calendar':
      return widget.category
        ? `${CATEGORIES[widget.category].label}, last 52 weeks`
        : 'All records, last 52 weeks';
    case 'findings':
      return 'Findings';
  }
}

export function WidgetContent({ widget }: { widget: Widget }) {
  switch (widget.type) {
    case 'stat':
      return (
        <WithAnalytics category={widget.category} height="h-14">
          {({ stats }) => {
            const stat = stats.find(({ key }) => key === widget.stat);
            const change = stat && describeChange(stat.value, stat.previous);
            return (
              <>
                <p className="text-2xl font-semibold tracking-tight tabular-nums">
                  {stat?.value == null ? '–' : STATS[stat.key].format(stat.value)}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {change ? `${change} vs previous period` : 'No earlier data to compare'}
                </p>
              </>
            );
          }}
        </WithAnalytics>
      );
    case 'trend':
      return (
        <WithAnalytics category={widget.category} height="h-64">
          {({ series, granularity }) => (
            <TrendChart
              series={series}
              granularity={granularity}
              metric={CATEGORY_CONFIG[widget.category].metrics[0]}
              color={CATEGORIES[widget.category].color}
            />
          )}
        </WithAnalytics>
      );
    case 'breakdown':
      return (
        <WithAnalytics category={widget.category} height="h-40">
          {({ breakdown }) => {
            const { format, label: rename } = CATEGORY_CONFIG[widget.category].breakdown;
            return breakdown.length === 0 ? (
              <p className="text-muted">Nothing recorded in this period.</p>
            ) : (
              <RankedBars
                items={breakdown.map(({ label, value }) => ({
                  label: rename?.(label) ?? label,
                  value,
                }))}
                format={format}
                color={CATEGORIES[widget.category].color}
              />
            );
          }}
        </WithAnalytics>
      );
    case 'calendar':
      return <CalendarWidget category={widget.category} />;
    case 'findings':
      return <FindingsWidget />;
  }
}

function Loaded<T>({
  query,
  height,
  children,
}: {
  query: UseQueryResult<T>;
  height: string;
  children: (data: T) => ReactNode;
}) {
  if (query.isPending) return <Skeleton className={height} />;
  if (query.isError) {
    return <LoadError message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
  }
  return (
    <div className={query.isPlaceholderData ? 'opacity-60' : undefined}>{children(query.data)}</div>
  );
}

/** Widgets of the same category share one request. */
function WithAnalytics({
  category,
  height,
  children,
}: {
  category: ActivityCategory;
  height: string;
  children: (data: CategoryAnalytics) => ReactNode;
}) {
  const { range } = useDateRange();
  const analytics = useCategoryAnalytics(category, range);
  return (
    <Loaded query={analytics} height={height}>
      {children}
    </Loaded>
  );
}

function CalendarWidget({ category }: { category: ActivityCategory | null }) {
  const router = useRouter();
  return (
    <ActivityCalendar
      category={category}
      onSelect={(date) =>
        router.push(`/activity?from=${date}&to=${date}${category ? `&category=${category}` : ''}`)
      }
    />
  );
}

function FindingsWidget() {
  const { range } = useDateRange();
  const insights = useInsights(range);
  return (
    <Loaded query={insights} height="h-40">
      {({ findings }) =>
        findings.length === 0 ? (
          <p className="text-muted">Nothing recorded in this period.</p>
        ) : (
          <ul className="space-y-3">
            {findings.slice(0, 4).map(({ id, title, detail }) => (
              <li key={id}>
                <p className="font-medium">{title}</p>
                <p className="mt-0.5 text-muted">{detail}</p>
              </li>
            ))}
          </ul>
        )
      }
    </Loaded>
  );
}
