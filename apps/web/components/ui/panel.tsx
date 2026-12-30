import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Button } from './button';
import { Notice } from './notice';

export function Panel({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn('min-w-0 rounded-lg border bg-surface p-5 shadow-panel sm:p-6', className)}
    >
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 className="font-semibold tracking-tight">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Notice tone="danger" className="items-center">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p>{message}</p>
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      </div>
    </Notice>
  );
}

/** Heights in percent of a small chart that has nothing to show yet. */
const EMPTY_BARS = [35, 60, 25, 85, 50];

export function EmptyState({
  title,
  chart = false,
  children,
  action,
}: {
  title: string;
  /** For places where a chart would be. */
  chart?: boolean;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-dashed border-control/40 bg-surface/50 px-6 py-12 text-center">
      {chart && (
        <span aria-hidden className="mx-auto mb-4 flex h-6 items-end justify-center gap-1">
          {EMPTY_BARS.map((height) => (
            <span
              key={height}
              className="w-1.5 rounded-sm bg-accent/50"
              style={{ height: `${height}%` }}
            />
          ))}
        </span>
      )}
      <h2 className="font-semibold tracking-tight">{title}</h2>
      <p className="mx-auto mt-1 max-w-md text-balance text-muted">{children}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
