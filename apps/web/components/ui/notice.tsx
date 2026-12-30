import { CircleAlert, CircleCheck, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const TONES = {
  danger: { icon: CircleAlert, box: 'bg-danger-soft', mark: 'text-danger', role: 'alert' },
  warning: { icon: TriangleAlert, box: 'bg-warning-soft', mark: '', role: 'status' },
  success: { icon: CircleCheck, box: 'bg-surface-muted', mark: 'text-success', role: 'status' },
} as const;

export function Notice({
  tone,
  children,
  className,
}: {
  tone: keyof typeof TONES;
  children: ReactNode;
  className?: string;
}) {
  const { icon: Icon, box, mark, role } = TONES[tone];
  return (
    <div
      role={role}
      className={cn(
        'flex items-start gap-2.5 rounded-md border border-foreground/5 p-3',
        box,
        className,
      )}
    >
      <Icon className={cn('mt-0.5 size-4 shrink-0', mark)} aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
