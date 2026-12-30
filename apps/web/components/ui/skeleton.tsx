import { cn } from '@/lib/utils';

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-pulse rounded-md bg-surface-muted', className)} />;
}

const BARS = [40, 65, 30, 80, 55, 70, 45, 90, 60, 35, 75, 50];

/** The outline of a page of analytics, so that nothing jumps when the numbers arrive. */
export function AnalyticsSkeleton({ stats }: { stats: number }) {
  return (
    <>
      <div
        aria-hidden
        className="grid grid-cols-2 gap-x-4 gap-y-6 rounded-lg border bg-surface p-5 shadow-panel sm:flex sm:h-34"
      >
        {Array.from({ length: stats }, (_, index) => (
          <div key={index} className="flex-1 space-y-3">
            <Skeleton className="h-4 w-20 max-w-full" />
            <Skeleton className="h-7 w-16" />
            <Skeleton className="h-3 w-24 max-w-full" />
          </div>
        ))}
      </div>
      <div aria-hidden className="rounded-lg border bg-surface p-5 shadow-panel sm:p-6">
        <Skeleton className="h-4 w-32" />
        <div className="mt-8 flex h-64 items-end gap-2 border-b sm:gap-4">
          {BARS.map((height) => (
            <div
              key={height}
              className="flex-1 animate-pulse rounded-t bg-surface-muted"
              style={{ height: `${height}%` }}
            />
          ))}
        </div>
      </div>
    </>
  );
}
