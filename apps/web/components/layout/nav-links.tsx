'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { NAVIGATION } from './navigation';

export function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="space-y-0.5">
      {NAVIGATION.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex h-9 items-center gap-2.5 rounded-md px-2.5 transition-colors',
              active
                ? 'bg-surface-muted font-medium text-foreground'
                : 'text-muted hover:bg-surface-muted hover:text-foreground',
            )}
          >
            <Icon className={cn('size-4', active && 'text-accent')} aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
