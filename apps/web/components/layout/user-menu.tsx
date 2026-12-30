'use client';

import { LogOut, Settings } from 'lucide-react';
import Link from 'next/link';
import { DropdownMenu } from 'radix-ui';
import { useAccount } from '@/hooks/use-account';
import { useLogout } from '@/hooks/use-logout';

const itemStyles =
  'flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 outline-none data-[highlighted]:bg-surface-muted [&_svg]:size-4 [&_svg]:text-muted';

export function UserMenu() {
  const { data: account } = useAccount();
  const logout = useLogout('/login');

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label="Account menu"
        className="ml-2 flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent ring-1 ring-accent/30 transition-shadow duration-150 hover:ring-2 hover:ring-accent/60 data-[state=open]:ring-2 data-[state=open]:ring-accent"
      >
        {account.displayName.charAt(0).toUpperCase()}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-50 w-56 rounded-lg border bg-surface p-1 shadow-popover data-[state=open]:animate-pop"
        >
          <div className="px-2 py-2">
            <p className="truncate font-medium">{account.displayName}</p>
            <p className="truncate text-xs text-muted">{account.email}</p>
          </div>
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <DropdownMenu.Item asChild className={itemStyles}>
            <Link href="/settings">
              <Settings aria-hidden /> Settings
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item
            className={itemStyles}
            disabled={logout.isPending}
            onSelect={() => logout.mutate()}
          >
            <LogOut aria-hidden /> Log out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
