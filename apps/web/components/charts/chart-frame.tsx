'use client';

import type { ReactNode } from 'react';
import type { TooltipContentProps } from 'recharts';

export interface ChartTable {
  columns: string[];
  rows: { key: string; cells: string[] }[];
}

/** Every chart also offers its numbers as a table, for screen readers and exact values. */
export function ChartFrame({
  label,
  table,
  children,
}: {
  label: string;
  table: ChartTable;
  children: ReactNode;
}) {
  return (
    <figure aria-label={label} className="min-w-0">
      <div className="h-64">{children}</div>
      <ChartTableView label={label} table={table} />
    </figure>
  );
}

export function ChartTableView({ label, table }: { label: string; table: ChartTable }) {
  return (
    <details className="mt-4 text-xs">
      <summary className="w-fit cursor-pointer rounded text-muted transition-colors duration-150 hover:text-foreground">
        View as table
      </summary>
      <div
        className="mt-2 max-h-64 overflow-auto"
        tabIndex={0}
        role="region"
        aria-label={`${label}, table`}
      >
        <table className="w-full tabular-nums">
          <thead className="sticky top-0 bg-surface">
            <tr>
              {table.columns.map((column, index) => (
                <th key={column} scope="col" className={cellStyles(index)}>
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map(({ key, cells }) => (
              <tr key={key} className="border-t">
                {cells.map((cell, index) => (
                  <td key={table.columns[index]} className={cellStyles(index)}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

const cellStyles = (index: number) =>
  `px-2 py-1.5 whitespace-nowrap ${index === 0 ? 'text-left' : 'text-right'}`;

export const AXIS = {
  axisLine: false,
  tick: { fill: 'var(--muted)', fontSize: 11 },
  tickLine: false,
  tickMargin: 8,
} as const;

export const GRID = {
  vertical: false,
  stroke: 'var(--border)',
  strokeDasharray: '2 5',
} as const;

/** Marks the column under the pointer. */
export const CURSOR = { fill: 'var(--accent)', fillOpacity: 0.08, stroke: 'none' } as const;

export function ChartLegend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="mb-5 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted">
      {items.map(({ label, color }) => (
        <li key={label} className="flex items-center gap-2">
          <span className="size-2 rounded-full" style={{ background: color }} aria-hidden />
          {label}
        </li>
      ))}
    </ul>
  );
}

export interface TooltipRow {
  label: string;
  value: string;
  color: string;
}

/** Builds a tooltip renderer from a function that describes one data point. */
export function chartTooltip<T>(describe: (point: T) => { title: string; rows: TooltipRow[] }) {
  return function ChartTooltip({ active, payload }: Partial<TooltipContentProps>) {
    const point = payload?.[0]?.payload as T | undefined;
    if (!active || !point) return null;
    const { title, rows } = describe(point);
    return (
      <div className="min-w-40 rounded-md border bg-surface px-3.5 py-3 text-xs shadow-popover">
        <p className="mb-2 font-semibold">{title}</p>
        {rows.map(({ label, value, color }) => (
          <p key={label} className="mt-1 flex items-center gap-2">
            <span className="size-2 rounded-full" style={{ background: color }} />
            <span className="text-muted">{label}</span>
            <span className="ml-auto pl-4 font-medium tabular-nums">{value}</span>
          </p>
        ))}
      </div>
    );
  };
}
