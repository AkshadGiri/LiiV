'use client';

import {
  addDays,
  type DateRange,
  dateRangeSchema,
  daysBetween,
  type Granularity,
  localDate,
} from '@liiv/shared';
import { useAccount } from '@/hooks/use-account';
import { useUrlState } from '@/hooks/use-url-state';

export const PRESETS = [
  { value: '1', label: 'Today' },
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
] as const;
const DEFAULT_PRESET = '30';

export type RangeSelection = (typeof PRESETS)[number]['value'] | 'custom';

/** Reads the selected range from the URL. Anything invalid falls back to the default. */
export function useDateRange() {
  const { data: account } = useAccount();
  const { params, update } = useUrlState();
  const today = localDate(new Date(), account.timezone);

  const custom = dateRangeSchema.safeParse({ from: params.get('from'), to: params.get('to') });
  const preset = PRESETS.find(({ value }) => value === params.get('range'))?.value;
  const days = preset ?? DEFAULT_PRESET;
  const range: DateRange = custom.success
    ? custom.data
    : { from: addDays(today, 1 - Number(days)), to: today };
  const selection: RangeSelection = custom.success ? 'custom' : days;

  const select = (value: RangeSelection) =>
    value === 'custom'
      ? update({ range: null, from: range.from, to: range.to, page: null })
      : update({ range: value, from: null, to: null, page: null });
  const setCustom = (next: DateRange) => update({ range: null, ...next, page: null });

  return { range, selection, today, select, setCustom };
}

/** Keeps a chart readable: at most about 30 marks. */
export function granularityFor({ from, to }: DateRange): Granularity {
  const days = daysBetween(from, to) + 1;
  if (days <= 31) return 'day';
  return days <= 210 ? 'week' : 'month';
}
