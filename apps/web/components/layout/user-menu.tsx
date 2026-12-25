'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { LogOut, Settings } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { DropdownMenu } from 'radix-ui';
import { toast } from 'sonner';
import { useAccount } from '@/hooks/use-account';
import { api, errorMessage } from '@/lib/api';

const itemStyles =
  'flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 outline-none data-[highlighted]:bg-surface-muted [&_svg]:size-4 [&_svg]:text-muted';

export function UserMenu() {
  const { data: account } = useAccount();
  const router = useRouter();
  const queryClient = useQueryClient();
  const logout = useMutation({
    mutationFn: () => api('/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      queryClient.clear();
      router.replace('/login');
      router.refresh();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label="Account menu"
        className="flex size-8 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent"
      >
        {account.displayName.charAt(0).toUpperCase()}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-50 w-56 rounded-lg border bg-surface p-1 shadow-lg"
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
