'use client';

import { type DeleteAccountInput } from '@liiv/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { useAccount } from '@/hooks/use-account';
import { api, errorMessage } from '@/lib/api';

export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  return open ? (
    <DeleteForm onCancel={() => setOpen(false)} />
  ) : (
    <Button variant="danger" onClick={() => setOpen(true)}>
      Delete account
    </Button>
  );
}

function DeleteForm({ onCancel }: { onCancel: () => void }) {
  const { data: account } = useAccount();
  const router = useRouter();
  const client = useQueryClient();
  const [email, setEmail] = useState('');
  const remove = useMutation({
    mutationFn: (body: DeleteAccountInput) => api('/account/delete', { method: 'POST', body }),
    onSuccess: () => {
      client.clear();
      toast.success('Your account and all its data were deleted.');
      router.replace('/login');
      router.refresh();
    },
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get('password');
    remove.mutate({ email, ...(typeof password === 'string' && { password }) });
  };

  return (
    <form
      noValidate
      onSubmit={submit}
      aria-label="Delete account"
      className="space-y-4 rounded-lg border bg-surface p-4"
    >
      <Notice tone="warning">
        This deletes every record, report, dashboard and API key at once. Nobody can bring them
        back. Download your data first if you want to keep it.
      </Notice>
      {remove.isError && <Notice tone="danger">{errorMessage(remove.error)}</Notice>}
      <TextField
        label="Type your email address to confirm"
        hint={account.email}
        type="email"
        autoComplete="off"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      {account.hasPassword && (
        <TextField
          label="Your password"
          name="password"
          type="password"
          autoComplete="current-password"
        />
      )}
      <div className="flex gap-2">
        <Button
          type="submit"
          variant="danger"
          pending={remove.isPending}
          disabled={email.trim().toLowerCase() !== account.email}
        >
          Delete account for good
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
