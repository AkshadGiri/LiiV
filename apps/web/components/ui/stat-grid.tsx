import type { Stat } from '@liiv/shared';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { ReactNode } from 'react';
import { describeChange, STATS } from '@/lib/stats';
import { cn } from '@/lib/utils';

export function StatGrid({ children, className }: { children: ReactNode; className?: string }) {
  // Each cell outlines itself into the gaps, so an incomplete last row stays blank.
  return (
    <dl
      className={cn(
        'grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-surface shadow-panel [&>*]:shadow-[0_0_0_1px_var(--border)]',
        // On phones, a single last cell takes the whole row.
        'max-sm:[&>:last-child:nth-child(odd)]:col-span-2',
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
  /** Null means that nothing was recorded. */
  value: string | null;
  note: ReactNode;
}) {
  return (
    <div className="p-4 transition-colors duration-150 hover:bg-surface-muted/50 sm:p-5">
      <dt className="flex min-w-0 items-center gap-2 text-muted">{label}</dt>
      <dd className="mt-3">
        <StatValue>{value}</StatValue>
      </dd>
      <dd className="mt-2 text-xs text-muted">{note}</dd>
    </div>
  );
}

/** "No data" and zero are different answers, so a missing value shows a faint dash. */
export function StatValue({ children }: { children: string | null }) {
  return (
    <span
      className={cn(
        'block text-[1.75rem] leading-none font-semibold tracking-tighter tabular-nums',
        children === null && 'text-control',
      )}
    >
      {children ?? '–'}
    </span>
  );
}

/** The arrow has no color of its own: whether more is better is for the reader to say. */
export function Comparison({ value, previous }: { value: number | null; previous: number | null }) {
  const change = describeChange(value, previous);
  if (!change) {
    return value === null ? 'Nothing recorded in this period' : 'No earlier data to compare';
  }
  const Arrow = change.startsWith('+') ? ArrowUp : change.startsWith('−') ? ArrowDown : null;
  return (
    <span className="flex flex-wrap items-center gap-x-1">
      <span className="flex items-center gap-0.5 font-medium text-foreground tabular-nums">
        {Arrow && <Arrow className="size-3 text-accent" aria-hidden />}
        {change}
      </span>{' '}
      <span className="whitespace-nowrap">vs previous period</span>
    </span>
  );
}

export function StatFromApi({ stat, label }: { stat: Stat; label?: ReactNode }) {
  const { label: name, format } = STATS[stat.key];
  return (
    <StatCell
      label={label ?? name}
      value={stat.value === null ? null : format(stat.value)}
      note={<Comparison value={stat.value} previous={stat.previous} />}
    />
  );
}
