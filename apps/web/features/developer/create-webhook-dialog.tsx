'use client';

import {
  type CreateWebhookInput,
  createWebhookSchema,
  type NewWebhook,
  WEBHOOK_EVENT_LABELS,
  WEBHOOK_EVENTS,
} from '@liiv/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { type FormEvent, useId, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { ModalContent } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import { api, errorMessage } from '@/lib/api';
import { refreshDeveloper } from './queries';

export function CreateWebhookButton({ onCreated }: { onCreated: (webhook: NewWebhook) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className={buttonVariants()}>
        <Plus aria-hidden /> Add webhook
      </Dialog.Trigger>
      <ModalContent title="Add webhook">
        <CreateWebhookForm
          onCreated={(webhook) => {
            setOpen(false);
            onCreated(webhook);
          }}
        />
      </ModalContent>
    </Dialog.Root>
  );
}

function CreateWebhookForm({ onCreated }: { onCreated: (webhook: NewWebhook) => void }) {
  const client = useQueryClient();
  const eventsErrorId = useId();
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const create = useMutation({
    mutationFn: (body: CreateWebhookInput) =>
      api<NewWebhook>('/developer/webhooks', { method: 'POST', body }),
    onSuccess: (webhook) => {
      onCreated(webhook);
      void refreshDeveloper(client);
    },
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = createWebhookSchema.safeParse({
      url: form.get('url'),
      events: form.getAll('events'),
    });
    setErrors(
      result.success
        ? {}
        : Object.fromEntries(
            result.error.issues.map(({ path, message }) => [String(path[0]), message]),
          ),
    );
    if (result.success) create.mutate(result.data);
  };

  return (
    <form noValidate onSubmit={submit} className="space-y-5">
      {create.isError && <Notice tone="danger">{errorMessage(create.error)}</Notice>}
      <TextField
        label="Address"
        name="url"
        type="url"
        autoComplete="off"
        placeholder="https://example.com/liiv"
        hint="LiiV sends a POST request here."
        error={errors.url}
      />
      <fieldset aria-describedby={errors.events ? eventsErrorId : undefined}>
        <legend className="mb-1.5 font-medium">Send a message when</legend>
        <div className="space-y-2">
          {WEBHOOK_EVENTS.map((event) => (
            <label key={event} className="flex items-center gap-2">
              <input type="checkbox" name="events" value={event} className="size-4 accent-accent" />
              {WEBHOOK_EVENT_LABELS[event]}
            </label>
          ))}
        </div>
        {errors.events && (
          <p id={eventsErrorId} role="alert" className="mt-1.5 text-xs text-danger">
            {errors.events}
          </p>
        )}
      </fieldset>
      <Button type="submit" className="w-full" pending={create.isPending}>
        Add webhook
      </Button>
    </form>
  );
}
