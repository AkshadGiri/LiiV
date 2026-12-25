'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { type ChangePasswordInput, changePasswordSchema, PASSWORD_MIN_LENGTH } from '@liiv/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { useAccount } from '@/hooks/use-account';
import { api, errorMessage } from '@/lib/api';
import { SESSIONS_KEY } from './session-list';

export function PasswordSettings() {
  const { data: account } = useAccount();
  return account.hasPassword ? <ChangePasswordForm /> : <SetPassword email={account.email} />;
}

/** Accounts created through a provider set a first password by proving control of the email. */
function SetPassword({ email }: { email: string }) {
  const send = useMutation({
    mutationFn: () => api('/auth/forgot-password', { method: 'POST', body: { email } }),
    onSuccess: () => toast.success(`Link requested for ${email}`),
    onError: (error) => toast.error(errorMessage(error)),
  });
  return (
    <div className="space-y-3">
      <p className="text-muted">
        This account has no password. We can email you a link to set one.
      </p>
      <Button variant="secondary" pending={send.isPending} onClick={() => send.mutate()}>
        Email me a link
      </Button>
    </div>
  );
}

function ChangePasswordForm() {
  const queryClient = useQueryClient();
  const { register, handleSubmit, reset, formState } = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '' },
  });
  const change = useMutation({
    mutationFn: (body: ChangePasswordInput) => api('/account/password', { method: 'POST', body }),
    onSuccess: async () => {
      reset();
      toast.success('Password changed. Other devices were signed out.');
      await queryClient.invalidateQueries({ queryKey: SESSIONS_KEY });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(event) => void handleSubmit((values) => change.mutate(values))(event)}
    >
      <TextField
        label="Current password"
        type="password"
        autoComplete="current-password"
        error={formState.errors.currentPassword?.message}
        {...register('currentPassword')}
      />
      <TextField
        label="New password"
        type="password"
        autoComplete="new-password"
        hint={`At least ${PASSWORD_MIN_LENGTH} characters`}
        error={formState.errors.newPassword?.message}
        {...register('newPassword')}
      />
      <Button type="submit" variant="secondary" pending={change.isPending}>
        Change password
      </Button>
    </form>
  );
}
