'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { newPasswordSchema, PASSWORD_MIN_LENGTH } from '@liiv/shared';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button, buttonVariants } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { useHashToken } from '@/hooks/use-hash-token';
import { api, errorMessage } from '@/lib/api';
import { linkStyles } from './auth-card';

const formSchema = z.object({ password: newPasswordSchema });
type FormValues = z.infer<typeof formSchema>;

export function ResetPasswordForm() {
  const token = useHashToken();
  const { register, handleSubmit, formState } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { password: '' },
  });
  const reset = useMutation({
    mutationFn: ({ password }: FormValues) =>
      api('/auth/reset-password', { method: 'POST', body: { token, password } }),
  });

  if (reset.isSuccess) {
    return (
      <div className="space-y-4">
        <Notice tone="success">Password saved. You were signed out on all devices.</Notice>
        <Link href="/login" className={buttonVariants({ className: 'w-full' })}>
          Log in
        </Link>
      </div>
    );
  }
  if (token === '') {
    return (
      <Notice tone="danger">
        This link is incomplete.{' '}
        <Link href="/forgot-password" className={linkStyles}>
          Request a new one
        </Link>
      </Notice>
    );
  }
  return (
    <form
      noValidate
      method="post"
      className="space-y-4"
      onSubmit={(event) => void handleSubmit((values) => reset.mutate(values))(event)}
    >
      {reset.isError && (
        <Notice tone="danger">
          {errorMessage(reset.error)}{' '}
          <Link href="/forgot-password" className={linkStyles}>
            Request a new link
          </Link>
        </Notice>
      )}
      <TextField
        label="New password"
        type="password"
        autoComplete="new-password"
        hint={`At least ${PASSWORD_MIN_LENGTH} characters`}
        error={formState.errors.password?.message}
        {...register('password')}
      />
      <Button type="submit" className="w-full" pending={reset.isPending}>
        Save password
      </Button>
    </form>
  );
}
