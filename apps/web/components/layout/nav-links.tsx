'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { NAVIGATION } from './navigation';

export function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="space-y-5">
      {NAVIGATION.map(({ title, links }) => (
        <div key={links[0]!.href} className="space-y-0.5">
          {title && <p className="px-2.5 pb-1.5 text-xs font-medium text-muted">{title}</p>}
          {links.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                onClick={onNavigate}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'group flex h-9 items-center gap-3 rounded-md px-2.5 transition-colors duration-150',
                  active
                    ? 'bg-accent-soft font-medium text-foreground'
                    : 'text-muted hover:bg-surface-muted hover:text-foreground',
                )}
              >
                <Icon
                  className={cn(
                    'size-4 shrink-0 transition-colors duration-150',
                    active ? 'text-accent' : 'group-hover:text-foreground',
                  )}
                  aria-hidden
                />
                {label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
