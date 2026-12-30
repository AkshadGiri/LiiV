'use client';

import type { ApiUsage } from '@liiv/shared';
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
import { formatDay, formatNumber } from '@/lib/format';
import { AXIS, ChartFrame, ChartLegend, chartTooltip, CURSOR, GRID } from './chart-frame';

type Day = ApiUsage['daily'][number];

const SERIES = [
  { label: 'Successful', color: 'var(--accent)', value: (day: Day) => day.requests - day.errors },
  { label: 'Errors', color: 'var(--danger)', value: (day: Day) => day.errors },
];
const shortDay = (date: string) => formatDay(date, { day: 'numeric', month: 'short' });

const DayTooltip = chartTooltip<Day>((day) => ({
  title: shortDay(day.date),
  rows: SERIES.map(({ label, color, value }) => ({
    label,
    color,
    value: formatNumber(value(day)),
  })),
}));

export function RequestsChart({ daily }: { daily: Day[] }) {
  return (
    <>
      <ChartLegend items={SERIES} />
      <ChartFrame
        label="API requests per day"
        table={{
          columns: ['Day', ...SERIES.map(({ label }) => label)],
          rows: daily.map((day) => ({
            key: day.date,
            cells: [shortDay(day.date), ...SERIES.map(({ value }) => formatNumber(value(day)))],
          })),
        }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={daily} margin={{ top: 4, right: 0, bottom: 0, left: -12 }}>
            <CartesianGrid {...GRID} />
            <XAxis dataKey="date" tickFormatter={shortDay} minTickGap={32} {...AXIS} />
            <YAxis allowDecimals={false} width={40} {...AXIS} />
            <Tooltip cursor={CURSOR} content={DayTooltip} />
            <BarStack radius={[5, 5, 0, 0]}>
              {SERIES.map(({ label, color, value }) => (
                <Bar
                  key={label}
                  name={label}
                  dataKey={value}
                  fill={color}
                  stroke="var(--surface)"
                  maxBarSize={22}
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
