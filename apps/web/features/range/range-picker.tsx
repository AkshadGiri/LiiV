'use client';

import { dateRangeSchema } from '@liiv/shared';
import { useState } from 'react';
import { controlStyles } from '@/components/ui/field';
import { cn } from '@/lib/utils';
import { PRESETS, type RangeSelection, useDateRange } from './use-date-range';

export function RangePicker() {
  const { range, selection, today, select, setCustom } = useDateRange();
  const [error, setError] = useState<string | null>(null);

  const change = (patch: Partial<typeof range>) => {
    const next = dateRangeSchema.safeParse({ ...range, ...patch });
    if (next.success) setCustom(next.data);
    setError(next.success ? null : 'Choose a start before the end, at most 366 days apart.');
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {selection === 'custom' && (
          <>
            {(['from', 'to'] as const).map((edge) => (
              <input
                // Remounts when the URL changes, for example with the back button.
                key={`${edge}-${range[edge]}`}
                type="date"
                aria-label={edge === 'from' ? 'Start date' : 'End date'}
                max={today}
                defaultValue={range[edge]}
                onBlur={(event) => event.target.value && change({ [edge]: event.target.value })}
                className={cn(controlStyles, 'w-auto')}
              />
            ))}
          </>
        )}
        <select
          aria-label="Date range"
          value={selection}
          onChange={(event) => {
            setError(null);
            select(event.target.value as RangeSelection);
          }}
          className={cn(controlStyles, 'w-auto')}
        >
          {PRESETS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
          <option value="custom">Custom range</option>
        </select>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
