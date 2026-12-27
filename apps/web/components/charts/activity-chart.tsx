'use client';

import { ACTIVITY_CATEGORIES, type Overview } from '@liiv/shared';
import {
  Bar,
  BarChart,
  BarStack,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CATEGORIES } from '@/lib/categories';
import { formatDay, formatNumber } from '@/lib/format';
import { AXIS, ChartFrame, chartTooltip } from './chart-frame';

type Day = Overview['daily'][number];

const shortDay = (date: string) => formatDay(date, { day: 'numeric', month: 'short' });
const count = (day: Day, category: (typeof ACTIVITY_CATEGORIES)[number]) =>
  day.counts[category] ?? 0;

const DayTooltip = chartTooltip<Day>((day) => ({
  title: formatDay(day.date, { weekday: 'short', day: 'numeric', month: 'short' }),
  rows: ACTIVITY_CATEGORIES.map((category) => ({
    label: CATEGORIES[category].label,
    value: formatNumber(count(day, category)),
    color: CATEGORIES[category].color,
  })),
}));

/** Records per day, stacked by category. */
export function ActivityChart({ daily }: { daily: Overview['daily'] }) {
  return (
    <>
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {ACTIVITY_CATEGORIES.map((category) => (
          <li key={category} className="flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-sm"
              style={{ background: CATEGORIES[category].color }}
            />
            {CATEGORIES[category].label}
          </li>
        ))}
      </ul>
      <ChartFrame
        label="Records per day by category"
        table={{
          columns: ['Day', ...ACTIVITY_CATEGORIES.map((category) => CATEGORIES[category].label)],
          rows: daily.map((day) => ({
            key: day.date,
            cells: [
              shortDay(day.date),
              ...ACTIVITY_CATEGORIES.map((category) => formatNumber(count(day, category))),
            ],
          })),
        }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={daily} margin={{ top: 4, right: 0, bottom: 0, left: -16 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="date" tickFormatter={shortDay} minTickGap={32} {...AXIS} />
            <YAxis allowDecimals={false} axisLine={false} {...AXIS} />
            <Tooltip
              cursor={{ fill: 'var(--surface-muted)', stroke: 'none' }}
              content={DayTooltip}
            />
            <BarStack radius={[4, 4, 0, 0]}>
              {ACTIVITY_CATEGORIES.map((category) => (
                <Bar
                  key={category}
                  name={CATEGORIES[category].label}
                  dataKey={(day: Day) => count(day, category)}
                  fill={CATEGORIES[category].color}
                  stroke="var(--surface)"
                  maxBarSize={24}
                  isAnimationActive={false}
                />
              ))}
            </BarStack>
          </BarChart>
        </ResponsiveContainer>
      </ChartFrame>
    </>
  );
}
