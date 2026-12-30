'use client';

import type { Notifications } from '@liiv/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CircleAlert, Info } from 'lucide-react';
import Link from 'next/link';
import { Popover } from 'radix-ui';
import { useState } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { LoadError } from '@/components/ui/panel';
import { Skeleton } from '@/components/ui/skeleton';
import { useAccount } from '@/hooks/use-account';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

const KEY = ['notifications'];
const POLL_MS = 60_000;

export function NotificationBell() {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const notifications = useQuery({
    queryKey: KEY,
    queryFn: () => api<Notifications>('/notifications'),
    refetchInterval: POLL_MS,
  });
  const markRead = useMutation({
    mutationFn: () => api('/notifications/read', { method: 'POST' }),
    // The items keep their mark while the list is open, so that new ones stand out.
    onSuccess: () =>
      client.setQueryData<Notifications>(KEY, (current) => current && { ...current, unread: 0 }),
  });
  const unread = notifications.data?.unread ?? 0;

  const change = (next: boolean) => {
    setOpen(next);
    if (next && unread > 0) markRead.mutate();
    if (!next) void client.invalidateQueries({ queryKey: KEY });
  };

  return (
    <Popover.Root open={open} onOpenChange={change}>
      <Popover.Trigger
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        className={buttonVariants({
          variant: 'ghost',
          size: 'icon',
          className: 'relative data-[state=open]:bg-surface-muted',
        })}
      >
        <Bell aria-hidden />
        {unread > 0 && (
          <span
            aria-hidden
            className="absolute top-0.5 right-0.5 min-w-4 rounded-full bg-accent px-1 text-center text-[0.625rem] leading-4 font-semibold text-on-accent"
          >
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={6}
          collisionPadding={8}
          aria-label="Notifications"
          className="z-50 max-h-[min(28rem,70dvh)] w-88 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-lg border bg-surface shadow-popover data-[state=open]:animate-pop"
        >
          <h2 className="border-b px-4 py-3 font-semibold">Notifications</h2>
          {notifications.isPending ? (
            <Skeleton className="m-4 h-24" />
          ) : notifications.isError ? (
            <div className="p-4">
              <LoadError
                message={errorMessage(notifications.error)}
                onRetry={() => void notifications.refetch()}
              />
            </div>
          ) : (
            <List items={notifications.data.items} onNavigate={() => change(false)} />
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function List({ items, onNavigate }: { items: Notifications['items']; onNavigate: () => void }) {
  const { data: account } = useAccount();
  if (items.length === 0) {
    return (
      <p className="p-4 text-muted">
        Nothing yet. You will hear about failed syncs, finished imports, weekly reports and keys
        that expire soon.
      </p>
    );
  }
  return (
    <ul className="divide-y">
      {items.map(({ id, tone, title, detail, href, read, createdAt }) => {
        const Icon = tone === 'problem' ? CircleAlert : Info;
        return (
          <li key={id}>
            <Link
              href={href}
              onClick={onNavigate}
              className="flex gap-3 px-4 py-3 hover:bg-surface-muted"
            >
              <Icon
                aria-hidden
                className={cn(
                  'mt-0.5 size-4 shrink-0',
                  tone === 'problem' ? 'text-danger' : 'text-muted',
                )}
              />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 font-medium">
                  {title}
                  {!read && (
                    <span className="size-2 shrink-0 rounded-full bg-accent">
                      <span className="sr-only">New</span>
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block break-words text-muted">{detail}</span>
                <span className="mt-1 block text-xs text-muted">
                  {formatDateTime(createdAt, account.timezone)}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
