'use client';

import { type KeyboardEvent, useRef, useState } from 'react';
import { formatDay, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ChartTableView } from './chart-frame';

export interface CalendarDay {
  date: string;
  count: number;
}

const STEPS = [30, 53, 76, 100];
const ROWS = 7;
const MOVES: Record<string, number> = {
  ArrowUp: -1,
  ArrowDown: 1,
  ArrowLeft: -ROWS,
  ArrowRight: ROWS,
};

/**
 * The share of the full color per number of records, in quarters of the active days, so that one
 * very busy day does not fade all others. The busiest day always has the full color.
 */
export function calendarShade(days: CalendarDay[]): (count: number) => number {
  const counts = days.map(({ count }) => count).filter((count) => count > 0);
  counts.sort((a, b) => a - b);
  const limits = [0.25, 0.5, 0.75].map((share) => counts[Math.ceil(counts.length * share) - 1]!);
  return (count) =>
    count === counts.at(-1) ? 100 : STEPS[limits.filter((limit) => count > limit).length]!;
}

const records = (count: number) =>
  `${count === 0 ? 'No' : formatNumber(count)} ${count === 1 ? 'record' : 'records'}`;
const fullDay = (date: string) =>
  formatDay(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const monthOf = (date: string) => date.slice(0, 7);

/** One square per day in columns of weeks. The first day must be a Monday. */
export function CalendarChart({
  days,
  color,
  onSelect,
}: {
  days: CalendarDay[];
  color: string;
  onSelect: (date: string) => void;
}) {
  const grid = useRef<HTMLDivElement>(null);
  // The arrow keys move inside the grid, so it takes one tab stop and not hundreds.
  const [active, setActive] = useState(days.length - 1);
  const [shown, setShown] = useState<CalendarDay | null>(null);
  const shade = calendarShade(days);
  const background = (count: number) =>
    count === 0
      ? 'var(--surface-muted)'
      : `color-mix(in oklab, ${color} ${shade(count)}%, var(--surface))`;

  const move = (event: KeyboardEvent) => {
    const step = MOVES[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const next = active + step;
    if (!days[next]) return;
    setActive(next);
    grid.current?.querySelector<HTMLElement>(`[data-index="${next}"]`)?.focus();
  };

  const months = new Map<string, number>();
  for (const { date, count } of days) {
    months.set(monthOf(date), (months.get(monthOf(date)) ?? 0) + count);
  }
  const weeks = Math.ceil(days.length / ROWS);
  const columns = { gridTemplateColumns: `repeat(${weeks}, minmax(0.625rem, 1fr))` };

  return (
    <figure aria-label="Records per day" className="min-w-0">
      {/* Starts at the right edge, where the latest days are. */}
      <div className="flex flex-row-reverse overflow-x-auto pb-1">
        <div className="min-w-[44rem] flex-1 p-0.5">
          <div className="mb-1 grid h-4 gap-[3px] text-xs text-muted" style={columns} aria-hidden>
            {Array.from({ length: weeks }, (_, week) => {
              const monday = days[week * ROWS]!.date;
              const previous = days[(week - 1) * ROWS]?.date;
              const starts = previous !== undefined && monthOf(previous) !== monthOf(monday);
              return (
                <span key={monday} className="w-0 whitespace-nowrap">
                  {starts && formatDay(monday, { month: 'short' })}
                </span>
              );
            })}
          </div>
          <div
            ref={grid}
            role="group"
            aria-label="Days. Use the arrow keys to move, and Enter to show the records of a day."
            className="grid grid-flow-col grid-rows-7 gap-[3px]"
            style={columns}
            onKeyDown={move}
            onMouseLeave={() => setShown(null)}
          >
            {days.map((day, index) => (
              <button
                key={day.date}
                type="button"
                data-index={index}
                tabIndex={index === active ? 0 : -1}
                aria-label={`${fullDay(day.date)}: ${records(day.count)}`}
                onClick={() => onSelect(day.date)}
                onMouseEnter={() => setShown(day)}
                onFocus={() => {
                  setActive(index);
                  setShown(day);
                }}
                onBlur={() => setShown(null)}
                className="aspect-square rounded-[3px] hover:outline-2 hover:outline-offset-1 hover:outline-accent"
                style={{ background: background(day.count) }}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-muted">
        <p className={cn(shown && 'text-foreground')}>
          {shown
            ? `${fullDay(shown.date)}: ${records(shown.count)}`
            : 'Choose a day to see its records.'}
        </p>
        <p className="flex items-center gap-1" aria-hidden>
          <span className="mr-1">Fewer</span>
          {[0, ...STEPS].map((step) => (
            <span
              key={step}
              className="size-2.5 rounded-[3px]"
              style={{
                background:
                  step === 0
                    ? 'var(--surface-muted)'
                    : `color-mix(in oklab, ${color} ${step}%, var(--surface))`,
              }}
            />
          ))}
          <span className="ml-1">More</span>
        </p>
      </div>
      <ChartTableView
        label="Records per month"
        table={{
          columns: ['Month', 'Records'],
          rows: [...months].map(([month, count]) => ({
            key: month,
            cells: [
              formatDay(`${month}-01`, { month: 'long', year: 'numeric' }),
              formatNumber(count),
            ],
          })),
        }}
      />
    </figure>
  );
}
