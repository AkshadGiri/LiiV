'use client';

import {
  DELIVERY_LOG_DAYS,
  type DeliveryInfo,
  MAX_WEBHOOKS,
  type NewWebhook,
  WEBHOOK_EVENT_LABELS,
  type WebhookInfo,
} from '@liiv/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { EmptyState, LoadError } from '@/components/ui/panel';
import { Skeleton } from '@/components/ui/skeleton';
import { useAccount } from '@/hooks/use-account';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { CreateWebhookButton } from './create-webhook-dialog';
import { refreshDeveloper, useDeliveries, useWebhooks } from './queries';
import { SecretDialog } from './secret-dialog';

export function Webhooks() {
  const { data: account } = useAccount();
  const [created, setCreated] = useState<NewWebhook | null>(null);
  if (account.demoExpiresAt) {
    return (
      <EmptyState title="Not available in the demo">
        With an account, LiiV can tell your own programs when something happens, such as a failed
        sync.
      </EmptyState>
    );
  }
  return (
    <>
      <WebhookList onCreated={setCreated} />
      <SecretDialog
        secret={created?.secret ?? null}
        title="Save the signing secret"
        description="Your program needs it to check that a message really comes from LiiV."
        warning="LiiV shows this secret only once. If you lose it, delete the webhook and add it again."
        copyLabel="Copy signing secret"
        onClose={() => setCreated(null)}
      />
    </>
  );
}

function WebhookList({ onCreated }: { onCreated: (webhook: NewWebhook) => void }) {
  const webhooks = useWebhooks();
  if (webhooks.isPending) return <Skeleton className="h-48" />;
  if (webhooks.isError) {
    return (
      <LoadError message={errorMessage(webhooks.error)} onRetry={() => void webhooks.refetch()} />
    );
  }
  if (webhooks.data.length === 0) {
    return (
      <EmptyState title="No webhooks yet" action={<CreateWebhookButton onCreated={onCreated} />}>
        LiiV can send a signed message to your own program when something happens, so it does not
        have to keep asking.
      </EmptyState>
    );
  }
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-xl text-muted">
          Messages say what happened, without personal content. Read the details with an API key.
        </p>
        {webhooks.data.length < MAX_WEBHOOKS ? (
          <CreateWebhookButton onCreated={onCreated} />
        ) : (
          <p>You have reached the limit of {MAX_WEBHOOKS} webhooks.</p>
        )}
      </div>
      <ul className="rounded-lg border bg-surface">
        {webhooks.data.map((webhook) => (
          <WebhookRow key={webhook.id} webhook={webhook} />
        ))}
      </ul>
    </>
  );
}

function WebhookRow({ webhook: { id, url, events, enabled } }: { webhook: WebhookInfo }) {
  const client = useQueryClient();
  const [showLog, setShowLog] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const options = {
    onError: (error: Error) => {
      toast.error(errorMessage(error));
    },
    onSettled: () => refreshDeveloper(client),
  };
  const test = useMutation({
    mutationFn: () => api(`/developer/webhooks/${id}/test`, { method: 'POST' }),
    onSuccess: () => setShowLog(true),
    ...options,
  });
  const toggle = useMutation({
    mutationFn: () =>
      api(`/developer/webhooks/${id}`, { method: 'PATCH', body: { enabled: !enabled } }),
    ...options,
  });
  const remove = useMutation({
    mutationFn: () => api(`/developer/webhooks/${id}`, { method: 'DELETE' }),
    onSuccess: () => toast.success('Webhook deleted'),
    ...options,
  });

  return (
    <li className="border-t p-4 first:border-t-0">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <code className="min-w-0 text-xs break-all">{url}</code>
        <span className="flex items-center gap-2 text-xs text-muted">
          <span
            aria-hidden
            className={cn('size-2 rounded-full', enabled ? 'bg-success' : 'bg-muted')}
          />
          {enabled ? 'On' : 'Off'}
        </span>
      </div>
      <ul aria-label="Events" className="mt-3 flex flex-wrap gap-1.5">
        {events.map((event) => (
          <li key={event} className="rounded bg-surface-muted px-2 py-0.5 text-xs">
            {WEBHOOK_EVENT_LABELS[event]}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        {enabled && (
          <Button
            variant="secondary"
            size="sm"
            pending={test.isPending}
            onClick={() => test.mutate()}
          >
            Send a test
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={showLog}
          onClick={() => setShowLog(!showLog)}
        >
          {showLog ? 'Hide deliveries' : 'Show deliveries'}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          pending={toggle.isPending}
          onClick={() => toggle.mutate()}
        >
          {enabled ? 'Switch off' : 'Switch on'}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
          Delete
        </Button>
      </div>
      {confirming && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-3">
          <p className="mr-2">Delete this webhook and its delivery history?</p>
          <Button
            variant="danger"
            size="sm"
            pending={remove.isPending}
            onClick={() => remove.mutate()}
          >
            Delete webhook
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
            Cancel
          </Button>
        </div>
      )}
      {showLog && <Deliveries id={id} enabled={enabled} />}
    </li>
  );
}

const STATUS: Record<DeliveryInfo['status'], { label: string; style: string }> = {
  PENDING: { label: 'Waiting', style: 'text-muted' },
  SUCCEEDED: { label: 'Delivered', style: 'text-success' },
  FAILED: { label: 'Failed', style: 'text-danger' },
};

function Deliveries({ id, enabled }: { id: string; enabled: boolean }) {
  const { data: account } = useAccount();
  const client = useQueryClient();
  const deliveries = useDeliveries(id);
  const resend = useMutation({
    mutationFn: (deliveryId: string) =>
      api(`/developer/webhooks/${id}/deliveries/${deliveryId}/resend`, { method: 'POST' }),
    onError: (error: Error) => {
      toast.error(errorMessage(error));
    },
    onSettled: () => refreshDeveloper(client),
  });
  return (
    <div className="mt-4 border-t pt-3">
      {deliveries.isPending ? (
        <Skeleton className="h-16" />
      ) : deliveries.isError ? (
        <LoadError
          message={errorMessage(deliveries.error)}
          onRetry={() => void deliveries.refetch()}
        />
      ) : deliveries.data.length === 0 ? (
        <p className="text-xs text-muted">
          Nothing was sent yet. Deliveries are listed for {DELIVERY_LOG_DAYS} days.
        </p>
      ) : (
        <ul className="divide-y text-xs" aria-label="Deliveries">
          {deliveries.data.map(({ id: key, event, status, attempts, error, createdAt }) => (
            <li key={key} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
              <code>{event}</code>
              <span className={STATUS[status].style}>{STATUS[status].label}</span>
              {error && (
                <span className="text-muted">
                  {error}
                  {status === 'PENDING' && ` LiiV will try again (${attempts} of 5 done).`}
                </span>
              )}
              <div className="ml-auto flex items-center gap-3">
                {enabled && status === 'FAILED' && (
                  <Button
                    variant="ghost"
                    size="sm"
                    pending={resend.isPending && resend.variables === key}
                    onClick={() => resend.mutate(key)}
                  >
                    Send again
                  </Button>
                )}
                <span className="text-muted tabular-nums">
                  {formatDateTime(createdAt, account.timezone)}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
