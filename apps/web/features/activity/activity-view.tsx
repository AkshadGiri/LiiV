'use client';

import { ACTIVITY_CATEGORIES, activityCategorySchema } from '@liiv/shared';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { controlStyles } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { PageHeader } from '@/components/ui/section';
import { ActivityCalendar } from '@/features/analytics/activity-calendar';
import { RangePicker } from '@/features/range/range-picker';
import { useDateRange } from '@/features/range/use-date-range';
import { useUrlState } from '@/hooks/use-url-state';
import { CATEGORIES } from '@/lib/categories';
import { cn } from '@/lib/utils';
import { ActivityTimeline } from './activity-timeline';
import { AddActivityButton } from './add-activity-dialog';

export function ActivityView() {
  const { params, update } = useUrlState();
  const { range } = useDateRange();
  const category = activityCategorySchema.safeParse(params.get('category')).data;
  const search = params.get('search') ?? undefined;
  const oldestFirst = params.get('sort') === 'oldest';

  return (
    <>
      <PageHeader
        title="Activity"
        description="Everything in your vault, in order."
        actions={<AddActivityButton />}
      />
      <Panel
        title={`${category ? CATEGORIES[category].label : 'All records'}, last 52 weeks`}
        className="mb-6"
      >
        <ActivityCalendar
          category={category ?? null}
          onSelect={(date) =>
            update({ range: null, from: date, to: date, search: null, page: null })
          }
        />
      </Panel>
      <div className="mb-4 flex flex-wrap items-start gap-2">
        <select
          aria-label="Category"
          value={category ?? ''}
          onChange={(event) => update({ category: event.target.value, page: null })}
          className={cn(controlStyles, 'w-auto')}
        >
          <option value="">All categories</option>
          {ACTIVITY_CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {CATEGORIES[value].label}
            </option>
          ))}
        </select>
        {/* A search covers all dates, so a match is never hidden by the range. */}
        {!search && <RangePicker />}
        <select
          aria-label="Order"
          value={oldestFirst ? 'oldest' : 'newest'}
          onChange={(event) =>
            update({ sort: event.target.value === 'oldest' ? 'oldest' : null, page: null })
          }
          className={cn(controlStyles, 'w-auto')}
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
        {search && (
          <Button variant="secondary" onClick={() => update({ search: null, page: null })}>
            Results for “{search}” <X aria-label="Clear search" />
          </Button>
        )}
      </div>
      <Panel title={search ? 'Search results' : 'Timeline'}>
        <ActivityTimeline
          category={category && [category]}
          search={search}
          range={search ? undefined : range}
          sort={oldestFirst ? 'oldest' : 'newest'}
        />
      </Panel>
    </>
  );
}
