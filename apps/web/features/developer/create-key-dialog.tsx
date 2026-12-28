'use client';

import {
  API_SCOPES,
  type ApiScope,
  type CreateApiKeyInput,
  createApiKeySchema,
  KEY_LIFETIMES,
  type NewApiKey,
  SCOPE_LABELS,
} from '@liiv/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { type FormEvent, useId, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { SelectField, TextField } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { api, errorMessage } from '@/lib/api';
import { refreshDeveloper } from './queries';

const NEVER = 'never';

export function CreateKeyButton({ onSecret }: { onSecret: (key: NewApiKey) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className={buttonVariants()}>
        <Plus aria-hidden /> Create key
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border bg-surface p-5 shadow-xl"
        >
          <div className="mb-4 flex items-center justify-between">
            <Dialog.Title className="text-base font-semibold">Create API key</Dialog.Title>
            <Dialog.Close
              aria-label="Close"
              className={buttonVariants({ variant: 'ghost', size: 'icon' })}
            >
              <X aria-hidden />
            </Dialog.Close>
          </div>
          <CreateKeyForm
            onCreated={(key) => {
              setOpen(false);
              onSecret(key);
            }}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function CreateKeyForm({ onCreated }: { onCreated: (key: NewApiKey) => void }) {
  const client = useQueryClient();
  const scopesErrorId = useId();
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const create = useMutation({
    mutationFn: (body: CreateApiKeyInput) =>
      api<NewApiKey>('/developer/keys', { method: 'POST', body }),
    onSuccess: (key) => {
      onCreated(key);
      void refreshDeveloper(client);
    },
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const lifetime = form.get('lifetime');
    const result = createApiKeySchema.safeParse({
      name: form.get('name'),
      scopes: form.getAll('scopes'),
      expiresInDays: lifetime === NEVER ? null : Number(lifetime),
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
        label="Name"
        name="name"
        maxLength={60}
        autoComplete="off"
        placeholder="Home dashboard"
        hint="Where you will use it, so you know which key to revoke."
        error={errors.name}
      />
      <fieldset aria-describedby={errors.scopes ? scopesErrorId : undefined}>
        <legend className="mb-1.5 font-medium">This key can read</legend>
        <div className="grid grid-cols-2 gap-2">
          {API_SCOPES.map((scope: ApiScope) => (
            <label key={scope} className="flex items-center gap-2">
              <input type="checkbox" name="scopes" value={scope} className="size-4 accent-accent" />
              {SCOPE_LABELS[scope]}
            </label>
          ))}
        </div>
        {errors.scopes && (
          <p id={scopesErrorId} role="alert" className="mt-1.5 text-xs text-danger">
            {errors.scopes}
          </p>
        )}
      </fieldset>
      <SelectField label="Expires" name="lifetime" defaultValue="90" error={errors.expiresInDays}>
        {KEY_LIFETIMES.map((days) => (
          <option key={days} value={days}>
            After {days} days
          </option>
        ))}
        <option value={NEVER}>Never</option>
      </SelectField>
      <Button type="submit" className="w-full" pending={create.isPending}>
        Create key
      </Button>
    </form>
  );
}
