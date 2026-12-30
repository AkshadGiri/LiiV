import type { ReactNode } from 'react';

export function AuthCard({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description: string;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <>
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-1 mb-6 text-muted">{description}</p>
      {children}
      {footer && <p className="mt-6 text-center text-muted">{footer}</p>}
    </>
  );
}

export const linkStyles = 'text-accent underline-offset-4 hover:underline';
