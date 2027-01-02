import { ChevronDown } from 'lucide-react';
import { type ComponentProps, type ReactNode, useId } from 'react';
import { cn } from '@/lib/utils';

export const controlStyles =
  'h-9 w-full rounded-md border border-control/50 bg-surface px-3 text-sm transition-colors duration-150 placeholder:text-muted not-disabled:hover:border-control focus:border-accent disabled:opacity-60 aria-invalid:border-danger';

/** A native select with the same look in every browser. Its width follows `className`. */
export function Select({ className, ...props }: ComponentProps<'select'>) {
  return (
    <span className={cn('relative block', className)}>
      <select className={cn(controlStyles, 'appearance-none pr-9')} {...props} />
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted"
        aria-hidden
      />
    </span>
  );
}

interface FieldProps {
  label: string;
  error?: string;
  hint?: ReactNode;
}

type TextFieldProps = FieldProps & ComponentProps<'input'>;

/** Shares the input, label and validation markup for text and password fields. */
function InputField({
  label,
  error,
  hint,
  className,
  trailing,
  ...props
}: TextFieldProps & { trailing?: ReactNode }) {
  const id = useId();
  const described = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  const input = (
    <input
      id={id}
      className={cn(controlStyles, trailing && 'pr-10', className)}
      aria-invalid={error ? true : undefined}
      aria-describedby={described}
      {...props}
    />
  );
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block font-medium">
        {label}
      </label>
      {trailing ? (
        <div className="relative">
          {input}
          {trailing}
        </div>
      ) : (
        input
      )}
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

/** A labelled input whose hint and error are announced by screen readers. */
export function TextField(props: TextFieldProps) {
  return <InputField {...props} />;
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
      <Select
        id={id}
        className={className}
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
