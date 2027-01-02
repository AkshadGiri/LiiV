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
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 data-[state=open]:animate-fade" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 left-0 z-50 w-64 overflow-y-auto border-r bg-surface p-3 shadow-popover data-[state=open]:animate-fade"
        >
          <div className="mb-4 flex h-9 items-center justify-between pl-2.5">
            <Dialog.Title>
              <Wordmark className="h-6" />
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
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-foreground focus:outline-none focus:ring-2"
      >
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-dvh flex-col border-r bg-surface md:flex">
        {/* As tall as the header, so both lines meet. */}
        <div className="flex h-15 shrink-0 items-center border-b px-5">
          <Link
            href="/overview"
            className="rounded-md transition-opacity duration-150 hover:opacity-80"
          >
            <Wordmark className="h-6" />
          </Link>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          <NavLinks />
        </div>
      </aside>
      <div className="page-glow min-w-0 bg-no-repeat">
        <header className="sticky top-0 z-30 flex h-15 items-center gap-2 border-b bg-background px-4 md:px-8">
          <MobileNav />
          <SearchBox />
          <div className="ml-auto flex items-center gap-1">
            <NotificationBell />
            <ThemeToggle />
            <UserMenu />
          </div>
        </header>
        <DemoBanner />
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto max-w-5xl px-4 py-6 sm:py-8 md:px-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
