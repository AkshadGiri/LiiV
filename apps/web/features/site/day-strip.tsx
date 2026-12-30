'use client';

import { ACTIVITY_CATEGORIES } from '@liiv/shared';
import { useState } from 'react';
import { describeActivity } from '@/features/activity/describe-activity';
import { CATEGORIES } from '@/lib/categories';
import { formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { EXAMPLE_DAY, placement } from './example-day';

const HOURS = [0, 6, 12, 18, 24];

/** One day from separate apps on one clock. Choosing a block shows the record behind it. */
export function DayStrip() {
  const [selected, setSelected] = useState(EXAMPLE_DAY[1]!);
  const { color } = CATEGORIES[selected.category];
  return (
    <figure>
      <div className="grid overflow-hidden rounded-xl border bg-surface lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="p-5 sm:p-7">
          <div className="space-y-3 sm:space-y-4">
            {ACTIVITY_CATEGORIES.map((category) => (
              <div
                key={category}
                className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[6rem_minmax(0,1fr)]"
              >
                <span className="text-xs text-muted sm:text-sm">{CATEGORIES[category].label}</span>
                <div className="relative h-9 rounded-md bg-surface-muted">
                  {EXAMPLE_DAY.filter((item) => item.category === category).map((item) => {
                    const { left, width } = placement(item);
                    const active = item.id === selected.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={active}
                        aria-label={`${item.title}, ${formatTime(item.occurredAt, 'UTC')}`}
                        onClick={() => setSelected(item)}
                        style={{
                          left: `${left}%`,
                          width: `${width}%`,
                          backgroundColor: CATEGORIES[category].color,
                        }}
                        className={cn(
                          'absolute inset-y-1 min-w-3 rounded transition-opacity',
                          // A larger area to touch than the block itself.
                          'after:absolute after:-inset-x-1.5 after:-inset-y-1',
                          active
                            ? 'ring-2 ring-foreground ring-offset-2 ring-offset-surface-muted'
                            : 'opacity-75 hover:opacity-100',
                        )}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <div
            aria-hidden
            className="mt-3 flex justify-between text-xs text-muted tabular-nums sm:pl-28"
          >
            {HOURS.map((hour) => (
              <span key={hour}>{String(hour).padStart(2, '0')}:00</span>
            ))}
          </div>
          <div className="mt-6 border-t pt-5" aria-live="polite">
            <p className="flex items-center gap-2 text-base font-semibold">
              <span
                className="size-2.5 rounded-sm"
                style={{ backgroundColor: color }}
                aria-hidden
              />
              {selected.title}
            </p>
            <p className="mt-1 text-muted">{describeActivity(selected)}</p>
            <p className="mt-1 text-muted">From {selected.source.name}</p>
          </div>
        </div>
        <div className="border-t bg-surface-muted p-5 lg:border-t-0 lg:border-l">
          <p className="mb-3 text-muted">The same record from the API</p>
          <pre
            tabIndex={0}
            aria-label="Record as JSON"
            className="h-80 overflow-auto font-mono text-xs leading-relaxed lg:h-[22rem]"
          >
            {JSON.stringify(selected, null, 2)}
          </pre>
        </div>
      </div>
      <figcaption className="mt-3 text-xs text-muted">
        An invented example day. Choose a block to see its record.
      </figcaption>
    </figure>
  );
}
