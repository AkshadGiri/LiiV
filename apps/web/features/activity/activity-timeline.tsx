'use client';

import {
  type ActivityCategory,
  type ActivityItem,
  type ActivityType,
  type DateRange,
  localDate,
  type ListActivitiesQuery,
} from '@liiv/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { LoadError } from '@/components/ui/panel';
import { Skeleton } from '@/components/ui/skeleton';
import { useAccount } from '@/hooks/use-account';
import { useUrlState } from '@/hooks/use-url-state';
import { apiPage, errorMessage } from '@/lib/api';
import { formatDay, formatNumber } from '@/lib/format';
import { ActivityRow } from './activity-row';

const PAGE_SIZE = 25;

interface TimelineProps {
  category?: ActivityCategory[];
  type?: ActivityType[];
  search?: string;
  range?: DateRange;
  sort?: ListActivitiesQuery['sort'];
}

/** Records grouped by local day, with paging kept in the URL. */
export function ActivityTimeline({
  category = [],
  type = [],
  search,
  range,
  sort = 'newest',
}: TimelineProps) {
  const { data: account } = useAccount();
  const { params, update } = useUrlState();
  const page = Math.max(1, Math.trunc(Number(params.get('page'))) || 1);

  const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE), sort });
  for (const item of category) query.append('category', item);
  for (const item of type) query.append('type', item);
  if (search) query.set('search', search);
  if (range) {
    query.set('from', range.from);
    query.set('to', range.to);
  }
  const activities = useQuery({
    queryKey: ['activities', query.toString()],
    queryFn: () => apiPage<ActivityItem>(`/activities?${query.toString()}`),
    placeholderData: keepPreviousData,
  });

  if (activities.isPending) return <Skeleton className="h-64" />;
  if (activities.isError) {
    return (
      <LoadError
        message={errorMessage(activities.error)}
        onRetry={() => void activities.refetch()}
      />
    );
  }
  const { items, pagination } = activities.data;
  const pages = Math.max(1, Math.ceil(pagination.total / PAGE_SIZE));
  if (pagination.total === 0) {
    return (
      <div className="text-muted">
        <p>No matching records.</p>
        {search ? (
          <p className="text-sm">Try another search word.</p>
        ) : !category.length ? (
          <p className="text-sm">Try a longer period.</p>
        ) : null}
      </div>
    );
  }

  return (
    <div className={activities.isPlaceholderData ? 'opacity-60' : undefined}>
      {groupByDay(items, account.timezone).map(({ day, entries }) => (
        <section key={day} className="mb-5">
          <h3 className="border-b pb-1.5 text-xs font-medium text-muted">
            {formatDay(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </h3>
          <ul className="divide-y">
            {entries.map((activity) => (
              <ActivityRow key={activity.id} activity={activity} timezone={account.timezone} />
            ))}
          </ul>
        </section>
      ))}
      <div className="flex items-center justify-between gap-4">
        <p className="text-xs text-muted tabular-nums">
          {formatNumber(pagination.total)} {pagination.total === 1 ? 'record' : 'records'}, page{' '}
          {page} of {pages}
        </p>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 1}
            onClick={() => update({ page: page > 2 ? String(Math.min(page - 1, pages)) : null })}
          >
            Previous
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={page >= pages}
            onClick={() => update({ page: String(page + 1) })}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}

function groupByDay(items: ActivityItem[], timezone: string) {
  const groups: { day: string; entries: ActivityItem[] }[] = [];
  for (const item of items) {
    const day = localDate(new Date(item.occurredAt), timezone);
    const last = groups.at(-1);
    if (last?.day === day) last.entries.push(item);
    else groups.push({ day, entries: [item] });
  }
  return groups;
}
