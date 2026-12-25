'use client';

import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { Button, buttonVariants } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { useHashToken } from '@/hooks/use-hash-token';
import { api, errorMessage } from '@/lib/api';

/** Asks for a click, so link previews and page reloads cannot use up the token. */
export function VerifyEmail() {
  const token = useHashToken();
  const verify = useMutation({
    mutationFn: () => api('/auth/verify-email', { method: 'POST', body: { token } }),
  });
  if (verify.isSuccess) {
    return (
      <div className="space-y-4">
        <Notice tone="success">Your email is confirmed.</Notice>
        <a href="/overview" className={buttonVariants({ className: 'w-full' })}>
          Continue to LiiV
        </a>
      </div>
    );
  }
  if (token === '' || verify.isError) {
    return (
      <div className="space-y-4">
        <Notice tone="danger">
          {verify.isError ? errorMessage(verify.error) : 'This link is incomplete.'}
        </Notice>
        <p className="text-muted">Log in and choose “Resend link” to get a new one.</p>
        <Link
          href="/overview"
          className={buttonVariants({ variant: 'secondary', className: 'w-full' })}
        >
          Go to LiiV
        </Link>
      </div>
    );
  }
  return (
    <Button className="w-full" pending={verify.isPending} onClick={() => verify.mutate()}>
      Confirm email
    </Button>
  );
}
