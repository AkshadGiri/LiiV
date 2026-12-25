'use client';

import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { api, errorMessage } from '@/lib/api';

export function VerifyEmailNotice({ email }: { email: string }) {
  const resend = useMutation({
    mutationFn: () => api('/auth/verify-email/resend', { method: 'POST' }),
    onSuccess: () => toast.success(`New link requested for ${email}`),
    onError: (error) => toast.error(errorMessage(error)),
  });
  return (
    <Notice tone="warning" className="mb-6 items-center">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p>Your email is not confirmed yet. Confirm it to enable Google and GitHub sign-in.</p>
        <Button
          variant="secondary"
          size="sm"
          pending={resend.isPending}
          onClick={() => resend.mutate()}
        >
          Resend link
        </Button>
      </div>
    </Notice>
  );
}
