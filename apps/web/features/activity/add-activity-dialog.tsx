'use client';

import {
  type ActivityCategory,
  type ActivityItem,
  type BookProgress,
  type CreateActivityInput,
  TYPE_LABELS,
} from '@liiv/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { SelectField } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { useAccount } from '@/hooks/use-account';
import { api, ApiError, errorMessage } from '@/lib/api';
import { EntryFields } from './entry-fields';
import { type EntryType, entryTypesFor, parseEntry } from './entry-form';
import { invalidateActivityData } from './invalidate';

export function AddActivityButton({ category }: { category?: ActivityCategory }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className={buttonVariants()}>
        <Plus aria-hidden /> Add entry
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border bg-surface p-5 shadow-xl"
        >
          <div className="mb-4 flex items-center justify-between">
            <Dialog.Title className="text-base font-semibold">Add entry</Dialog.Title>
            <Dialog.Close
              aria-label="Close"
              className={buttonVariants({ variant: 'ghost', size: 'icon' })}
            >
              <X aria-hidden />
            </Dialog.Close>
          </div>
          <EntryForm types={entryTypesFor(category)} onSaved={() => setOpen(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function EntryForm({ types, onSaved }: { types: EntryType[]; onSaved: () => void }) {
  const { data: account } = useAccount();
  const queryClient = useQueryClient();
  const [type, setType] = useState<EntryType>(types[0] ?? 'WORKOUT');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const books = useQuery({
    queryKey: ['books'],
    queryFn: () => api<BookProgress[]>('/books'),
    enabled: type === 'READING_SESSION',
  });
  const save = useMutation({
    mutationFn: (body: CreateActivityInput) =>
      api<ActivityItem>('/activities', { method: 'POST', body }),
    onSuccess: async () => {
      toast.success('Entry added');
      onSaved();
      await invalidateActivityData(queryClient);
    },
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = parseEntry(type, new FormData(event.currentTarget), account.timezone);
    setErrors(result.ok ? {} : result.errors);
    if (result.ok) save.mutate(result.input);
  };

  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      {save.isError && <Notice tone="danger">{describeFailure(save.error)}</Notice>}
      {types.length > 1 && (
        <SelectField
          label="Type"
          value={type}
          onChange={(event) => {
            setType(event.target.value as EntryType);
            setErrors({});
          }}
        >
          {types.map((value) => (
            <option key={value} value={value}>
              {TYPE_LABELS[value]}
            </option>
          ))}
        </SelectField>
      )}
      <div key={type} className="grid gap-4 sm:grid-cols-2">
        <EntryFields
          type={type}
          timezone={account.timezone}
          errors={errors}
          bookTitles={books.data?.map(({ title }) => title) ?? []}
        />
      </div>
      <p className="text-xs text-muted">Times are in {account.timezone.replaceAll('_', ' ')}.</p>
      <Button type="submit" className="w-full" pending={save.isPending}>
        Save entry
      </Button>
    </form>
  );
}

/** The server also checks the clock, for example that an entry is not in the future. */
function describeFailure(error: unknown): string {
  const detail = error instanceof ApiError ? error.body?.details?.[0] : undefined;
  return detail?.path === 'startedAt' ? `The time ${detail.message}.` : errorMessage(error);
}
