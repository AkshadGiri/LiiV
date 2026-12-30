/** Horizontal bars with the value beside each one. */
export function RankedBars({
  items,
  format,
  color,
}: {
  items: { label: string; value: number }[];
  format: (value: number) => string;
  color: string;
}) {
  const max = Math.max(...items.map(({ value }) => value), 1);
  return (
    <ul className="space-y-4">
      {items.map(({ label, value }) => (
        <li key={label}>
          <div className="mb-1.5 flex justify-between gap-4">
            <span className="truncate">{label}</span>
            <span className="shrink-0 font-medium tabular-nums">{format(value)}</span>
          </div>
          <div className="h-1.5 rounded-full bg-surface-muted" aria-hidden>
            <div
              className="h-full rounded-full"
              style={{ width: `${(value / max) * 100}%`, background: color }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
