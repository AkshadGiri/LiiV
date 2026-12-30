import type { ReactNode } from 'react';

export function SiteSection({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="grid scroll-mt-16 gap-8 border-t py-16 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-16 lg:py-20"
    >
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-balance">{title}</h2>
        <p className="mt-3 text-muted">{description}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}
