'use client';

import type { ActivityItem } from '@liiv/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { api, errorMessage } from '@/lib/api';
import { CATEGORIES } from '@/lib/categories';
import { formatDateTime, formatShortDate, formatTime } from '@/lib/format';
import { describeActivity } from './describe-activity';
import { invalidateActivityData } from './invalidate';

export function ActivityRow({
  activity,
  timezone,
  showDate = false,
}: {
  activity: ActivityItem;
  timezone: string;
  /** For lists without day headings. */
  showDate?: boolean;
}) {
  const { icon: Icon, color } = CATEGORIES[activity.category];
  return (
    <li className="flex items-center gap-3 py-2.5">
      <Icon className="size-4 shrink-0" style={{ color }} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">
          {activity.url ? (
            <a href={activity.url} target="_blank" rel="noreferrer" className="hover:underline">
              {activity.title}
            </a>
          ) : (
            activity.title
          )}
        </p>
        <p className="truncate text-xs text-muted">{describeActivity(activity)}</p>
      </div>
      {activity.source.isSimulated && (
        <span className="hidden rounded border px-1.5 py-0.5 text-xs text-muted sm:block">
          Simulated
        </span>
      )}
      <time dateTime={activity.occurredAt} className="shrink-0 text-xs text-muted tabular-nums">
        {showDate ? (
          <>
            <span className="sm:hidden">{formatShortDate(activity.occurredAt, timezone)}</span>
            <span className="hidden sm:inline">
              {formatDateTime(activity.occurredAt, timezone)}
            </span>
          </>
        ) : (
          formatTime(activity.occurredAt, timezone)
        )}
      </time>
      {activity.source.id === 'manual' && <DeleteButton activity={activity} />}
    </li>
  );
}

/** Asks once more in place, so a single misplaced click never deletes a record. */
function DeleteButton({ activity }: { activity: ActivityItem }) {
  const [confirming, setConfirming] = useState(false);
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: () => api(`/activities/${activity.id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      toast.success('Entry deleted');
      await invalidateActivityData(queryClient);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  if (!confirming) {
    return (
      <Button
        variant="ghost"
        size="icon"
        className="size-8"
        aria-label={`Delete ${activity.title}`}
        onClick={() => setConfirming(true)}
      >
        <Trash2 aria-hidden />
      </Button>
    );
  }
  return (
    <Button
      variant="danger"
      size="sm"
      autoFocus
      pending={remove.isPending}
      onClick={() => remove.mutate()}
      onBlur={() => !remove.isPending && setConfirming(false)}
    >
      Confirm delete
    </Button>
  );
}
