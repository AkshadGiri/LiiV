'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { type LoginInput, loginSchema } from '@liiv/shared';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { errorMessage } from '@/lib/api';
import { linkStyles } from './auth-card';
import { useStartSession } from './use-auth-form';

export function LoginForm() {
  const login = useStartSession<LoginInput>('/auth/login');
  const { register, handleSubmit, formState } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  return (
    <form
      noValidate
      method="post"
      className="space-y-4"
      onSubmit={(event) => void handleSubmit((values) => login.mutate(values))(event)}
    >
      {login.isError && <Notice tone="danger">{errorMessage(login.error)}</Notice>}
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
        autoComplete="current-password"
        error={formState.errors.password?.message}
        {...register('password')}
      />
      <Button type="submit" className="w-full" pending={login.isPending || login.isSuccess}>
        Log in
      </Button>
      <p className="text-center">
        <Link href="/forgot-password" className={linkStyles}>
          Forgot your password?
        </Link>
      </p>
    </form>
  );
}
