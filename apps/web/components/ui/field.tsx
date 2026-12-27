import { type ComponentProps, type ReactNode, useId } from 'react';
import { cn } from '@/lib/utils';

export const controlStyles =
  'h-9 w-full rounded-md border border-control/50 bg-surface px-3 text-sm placeholder:text-muted disabled:opacity-60 aria-invalid:border-danger';

interface FieldProps {
  label: string;
  error?: string;
  hint?: ReactNode;
}

/** A labelled input whose hint and error are announced by screen readers. */
export function TextField({
  label,
  error,
  hint,
  className,
  ...props
}: FieldProps & ComponentProps<'input'>) {
  const id = useId();
  const described = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block font-medium">
        {label}
      </label>
      <input
        id={id}
        className={cn(controlStyles, className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={described}
        {...props}
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-xs text-muted">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

export function SelectField({
  label,
  error,
  className,
  ...props
}: Omit<FieldProps, 'hint'> & ComponentProps<'select'>) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block font-medium">
        {label}
      </label>
      <select
        id={id}
        className={cn(controlStyles, className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        {...props}
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
