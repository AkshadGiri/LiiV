'use client';

import { Menu, X } from 'lucide-react';
import Link from 'next/link';
import { Dialog } from 'radix-ui';
import { type ReactNode, useState } from 'react';
import { Wordmark } from '@/components/brand/wordmark';
import { buttonVariants } from '@/components/ui/button';
import { NotificationBell } from '@/features/notifications/notification-bell';
import { DemoBanner } from './demo-banner';
import { NavLinks } from './nav-links';
import { SearchBox } from './search-box';
import { ThemeToggle } from './theme-toggle';
import { UserMenu } from './user-menu';

function MobileNav() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        aria-label="Open navigation"
        className={buttonVariants({ variant: 'ghost', size: 'icon', className: 'md:hidden' })}
      >
        <Menu aria-hidden />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 left-0 z-50 w-64 border-r bg-surface p-3"
        >
          <div className="mb-4 flex h-9 items-center justify-between pl-2.5">
            <Dialog.Title>
              <Wordmark className="h-5" />
            </Dialog.Title>
            <Dialog.Close
              aria-label="Close navigation"
              className={buttonVariants({ variant: 'ghost', size: 'icon' })}
            >
              <X aria-hidden />
            </Dialog.Close>
          </div>
          <NavLinks onNavigate={() => setOpen(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[14rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh border-r bg-surface p-3 md:block">
        <Link href="/overview" className="mb-4 flex h-9 w-fit items-center rounded-md px-2.5">
          <Wordmark className="h-5" />
        </Link>
        <NavLinks />
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background px-4 md:px-8">
          <MobileNav />
          <SearchBox />
          <div className="ml-auto flex items-center gap-2">
            <NotificationBell />
            <ThemeToggle />
            <UserMenu />
          </div>
        </header>
        <DemoBanner />
        <main className="mx-auto max-w-5xl px-4 py-8 md:px-8">{children}</main>
      </div>
    </div>
  );
}
