'use client';

import {
  ACTIVITY_CATEGORIES,
  type ActivityCategory,
  addDays,
  type DateRange,
  localDate,
} from '@liiv/shared';
import { CalendarChart } from '@/components/charts/calendar-chart';
import { LoadError } from '@/components/ui/panel';
import { Skeleton } from '@/components/ui/skeleton';
import { useAccount } from '@/hooks/use-account';
import { errorMessage } from '@/lib/api';
import { CATEGORIES } from '@/lib/categories';
import { useOverview } from './queries';

const WEEKS = 52;

/** The last 52 weeks up to today, starting on a Monday. */
export function calendarRange(today: string): DateRange {
  const daysSinceMonday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  return { from: addDays(today, -daysSinceMonday - (WEEKS - 1) * 7), to: today };
}

/** A year at a glance. It has its own period, because a short one would show no pattern. */
export function ActivityCalendar({
  category,
  onSelect,
}: {
  category: ActivityCategory | null;
  onSelect: (date: string) => void;
}) {
  const { data: account } = useAccount();
  const overview = useOverview(calendarRange(localDate(new Date(), account.timezone)));
  if (overview.isPending) return <Skeleton className="h-40" />;
  if (overview.isError) {
    return (
      <LoadError message={errorMessage(overview.error)} onRetry={() => void overview.refetch()} />
    );
  }
  const counted: readonly ActivityCategory[] = category ? [category] : ACTIVITY_CATEGORIES;
  return (
    <CalendarChart
      days={overview.data.daily.map(({ date, counts }) => ({
        date,
        count: counted.reduce((sum, item) => sum + (counts[item] ?? 0), 0),
      }))}
      color={category ? CATEGORIES[category].color : 'var(--accent)'}
      onSelect={onSelect}
    />
  );
}
