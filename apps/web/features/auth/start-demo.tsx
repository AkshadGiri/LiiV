'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { api, errorMessage } from '@/lib/api';

/** Opens a private workspace with simulated data. */
export function StartDemo({
  children,
  size,
  className,
}: {
  children: string;
  size?: 'md' | 'lg';
  className?: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const start = useMutation({
    mutationFn: () =>
      api('/demo', {
        method: 'POST',
        body: { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
      }),
    onSuccess: () => {
      queryClient.clear();
      router.push('/overview');
      router.refresh();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  return (
    <Button
      variant="secondary"
      size={size}
      className={className}
      pending={start.isPending || start.isSuccess}
      onClick={() => start.mutate()}
    >
      {children}
    </Button>
  );
}
