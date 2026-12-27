import type { Stat } from '@liiv/shared';
import type { ReactNode } from 'react';
import { describeChange, STATS } from '@/lib/stats';
import { cn } from '@/lib/utils';

export function StatGrid({ children, className }: { children: ReactNode; className?: string }) {
  // Each cell outlines itself into the gaps, so an incomplete last row stays blank.
  return (
    <dl
      className={cn(
        'grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-surface [&>*]:shadow-[0_0_0_1px_var(--border)]',
        className,
      )}
    >
      {children}
    </dl>
  );
}

export function StatCell({
  label,
  value,
  note,
}: {
  label: ReactNode;
  value: string;
  note?: string | null;
}) {
  return (
    <div className="p-4">
      <dt className="flex items-center gap-2 text-muted">{label}</dt>
      <dd className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums">{value}</dd>
      <dd className="mt-1 text-xs text-muted">{note ?? ' '}</dd>
    </div>
  );
}

/** "No data" and zero are different answers, so a missing value shows a dash. */
export function StatFromApi({ stat, label }: { stat: Stat; label?: ReactNode }) {
  const { label: name, format } = STATS[stat.key];
  const change = describeChange(stat.value, stat.previous);
  return (
    <StatCell
      label={label ?? name}
      value={stat.value === null ? '–' : format(stat.value)}
      note={change ? `${change} vs previous period` : 'No earlier data to compare'}
    />
  );
}
