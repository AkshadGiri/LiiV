'use client';

import type { Bucket, Granularity } from '@liiv/shared';
import { useId } from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDay } from '@/lib/format';
import { AXIS, ChartFrame, chartTooltip, CURSOR, GRID } from './chart-frame';

export interface TrendMetric {
  label: string;
  /** Null leaves a gap: the period has no records to average. */
  value: (bucket: Bucket) => number | null;
  format: (value: number) => string;
  /** Totals are bars; averages are lines. */
  form: 'bar' | 'line';
  /** Axis ticks are multiples of this, for example 60 to land on whole hours. */
  step?: number;
}

interface Point {
  start: string;
  value: number | null;
}

function bucketLabel(start: string, granularity: Granularity): string {
  if (granularity === 'month') return formatDay(start, { month: 'short', year: 'numeric' });
  const day = formatDay(start, { day: 'numeric', month: 'short' });
  return granularity === 'week' ? `Week of ${day}` : day;
}

function axisTicks(points: Point[], step: number): number[] {
  const max = Math.max(...points.map(({ value }) => value ?? 0), step);
  const interval = Math.ceil(max / step / 4) * step;
  return Array.from({ length: Math.ceil(max / interval) + 1 }, (_, index) => index * interval);
}

export function TrendChart({
  series,
  granularity,
  metric,
  color,
}: {
  series: Bucket[];
  granularity: Granularity;
  metric: TrendMetric;
  color: string;
}) {
  const fade = useId();
  const points: Point[] = series.map((bucket) => ({
    start: bucket.start,
    value: metric.value(bucket),
  }));
  const display = (value: number | null) => (value === null ? 'No data' : metric.format(value));
  const content = chartTooltip<Point>(({ start, value }) => ({
    title: bucketLabel(start, granularity),
    rows: [{ label: metric.label, value: display(value), color }],
  }));
  const ticks = metric.step ? axisTicks(points, metric.step) : undefined;

  return (
    <ChartFrame
      label={`${metric.label} per ${granularity}`}
      table={{
        columns: ['Period', metric.label],
        rows: points.map(({ start, value }) => ({
          key: start,
          cells: [bucketLabel(start, granularity), display(value)],
        })),
      }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.22} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid {...GRID} />
          <XAxis
            dataKey="start"
            tickFormatter={(start: string) =>
              granularity === 'week'
                ? formatDay(start, { day: 'numeric', month: 'short' })
                : bucketLabel(start, granularity)
            }
            minTickGap={32}
            {...AXIS}
          />
          <YAxis
            width={52}
            allowDecimals={false}
            ticks={ticks}
            domain={ticks ? [0, ticks.at(-1)!] : undefined}
            tickFormatter={metric.format}
            {...AXIS}
          />
          <Tooltip
            cursor={
              metric.form === 'bar' ? CURSOR : { stroke: 'var(--control)', strokeDasharray: '3 4' }
            }
            content={content}
          />
          {metric.form === 'bar' ? (
            <Bar
              dataKey="value"
              fill={color}
              radius={[5, 5, 0, 0]}
              maxBarSize={22}
              isAnimationActive={false}
            />
          ) : (
            <>
              <Area
                dataKey="value"
                stroke="none"
                fill={`url(#${fade})`}
                activeDot={false}
                isAnimationActive={false}
              />
              <Line
                dataKey="value"
                stroke={color}
                strokeWidth={2}
                strokeLinecap="round"
                // Dots keep a single recorded night visible between gaps.
                dot={{ r: 2.5, fill: color, strokeWidth: 0 }}
                activeDot={{ r: 4, stroke: 'var(--surface)', strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </>
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}
