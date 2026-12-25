'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { type ForgotPasswordInput, forgotPasswordSchema } from '@liiv/shared';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { api, errorMessage } from '@/lib/api';

export function ForgotPasswordForm() {
  const { register, handleSubmit, formState } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });
  const request = useMutation({
    mutationFn: (body: ForgotPasswordInput) =>
      api('/auth/forgot-password', { method: 'POST', body }),
  });
  if (request.isSuccess) {
    return (
      <Notice tone="success">
        If an account uses {request.variables.email}, a reset link is on its way. It works for 1
        hour.
      </Notice>
    );
  }
  return (
    <form
      noValidate
      method="post"
      className="space-y-4"
      onSubmit={(event) => void handleSubmit((values) => request.mutate(values))(event)}
    >
      {request.isError && <Notice tone="danger">{errorMessage(request.error)}</Notice>}
      <TextField
        label="Email"
        type="email"
        autoComplete="email"
        error={formState.errors.email?.message}
        {...register('email')}
      />
      <Button type="submit" className="w-full" pending={request.isPending}>
        Send reset link
      </Button>
    </form>
  );
}
