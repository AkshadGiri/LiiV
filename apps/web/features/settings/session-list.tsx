'use client';

import type { SessionInfo } from '@liiv/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { Skeleton } from '@/components/ui/skeleton';
import { useAccount } from '@/hooks/use-account';
import { api, errorMessage } from '@/lib/api';
import { describeUserAgent, formatDateTime } from '@/lib/format';

export const SESSIONS_KEY = ['account', 'sessions'];

export function SessionList() {
  const { data: account } = useAccount();
  const queryClient = useQueryClient();
  const sessions = useQuery({
    queryKey: SESSIONS_KEY,
    queryFn: () => api<SessionInfo[]>('/account/sessions'),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => api(`/account/sessions/${id}`, { method: 'DELETE' }),
    onSuccess: () => toast.success('Device signed out'),
    onError: (error) => toast.error(errorMessage(error)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: SESSIONS_KEY }),
  });

  if (sessions.isPending) return <Skeleton className="h-16" />;
  if (sessions.isError) {
    return (
      <Notice tone="danger">
        {errorMessage(sessions.error)}{' '}
        <button className="underline" onClick={() => void sessions.refetch()}>
          Try again
        </button>
      </Notice>
    );
  }
  return (
    <ul className="rounded-lg border bg-surface">
      {sessions.data.map((session) => (
        <li
          key={session.id}
          className="flex items-center justify-between gap-4 border-t px-4 py-3 first:border-t-0"
        >
          <div className="min-w-0">
            <p className="font-medium">{describeUserAgent(session.userAgent)}</p>
            <p className="text-xs text-muted">
              Last active {formatDateTime(session.lastUsedAt, account.timezone)}
            </p>
          </div>
          {session.current ? (
            <span className="text-xs text-muted">This device</span>
          ) : (
            <Button
              variant="danger"
              size="sm"
              pending={revoke.isPending && revoke.variables === session.id}
              onClick={() => revoke.mutate(session.id)}
            >
              Sign out
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
