import { cva, type VariantProps } from 'class-variance-authority';
import { LoaderCircle } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

const styles = cva(
  'inline-flex items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap transition duration-150 active:not-disabled:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary:
          'bg-accent text-on-accent shadow-[inset_0_1px_0_rgb(255_255_255/0.2)] hover:bg-accent-hover',
        secondary: 'border bg-surface shadow-panel hover:border-control/60 hover:bg-surface-muted',
        ghost: 'text-muted hover:bg-surface-muted hover:text-foreground',
        danger: 'border bg-surface text-danger hover:border-danger/40 hover:bg-danger-soft',
      },
      size: { md: 'h-9 px-4', sm: 'h-8 px-3 text-xs', lg: 'h-11 px-5 text-base', icon: 'size-9' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

type Variants = VariantProps<typeof styles>;

export function buttonVariants({ className, ...variants }: Variants & { className?: string } = {}) {
  return cn(styles(variants), className);
}

export function Button({
  variant,
  size,
  className,
  pending = false,
  disabled,
  type = 'button',
  children,
  ...props
}: ComponentProps<'button'> & Variants & { pending?: boolean }) {
  return (
    <button
      type={type}
      className={buttonVariants({ variant, size, className })}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      {...props}
    >
      {pending && <LoaderCircle className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
