'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { PASSWORD_MIN_LENGTH, type SignupInput, signupSchema } from '@liiv/shared';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { errorMessage } from '@/lib/api';
import { useStartSession } from './use-auth-form';

export function SignupForm() {
  const signup = useStartSession<SignupInput>('/auth/signup');
  const { register, handleSubmit, formState } = useForm<SignupInput>({
    resolver: zodResolver(signupSchema),
    defaultValues: { displayName: '', email: '', password: '' },
  });
  const submit = handleSubmit((values) =>
    signup.mutate({ ...values, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
  );
  return (
    <form noValidate method="post" className="space-y-4" onSubmit={(event) => void submit(event)}>
      {signup.isError && <Notice tone="danger">{errorMessage(signup.error)}</Notice>}
      <TextField
        label="Name"
        autoComplete="name"
        error={formState.errors.displayName?.message}
        {...register('displayName')}
      />
      <TextField
        label="Email"
        type="email"
        autoComplete="email"
        error={formState.errors.email?.message}
        {...register('email')}
      />
      <TextField
        label="Password"
        type="password"
        autoComplete="new-password"
        hint={`At least ${PASSWORD_MIN_LENGTH} characters`}
        error={formState.errors.password?.message}
        {...register('password')}
      />
      <Button type="submit" className="w-full" pending={signup.isPending || signup.isSuccess}>
        Create account
      </Button>
    </form>
  );
}
