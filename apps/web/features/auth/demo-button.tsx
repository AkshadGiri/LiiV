'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { api, errorMessage } from '@/lib/api';

export function DemoButton() {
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
      router.replace('/overview');
      router.refresh();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  return (
    <div className="mt-6 border-t pt-6">
      <Button
        variant="secondary"
        className="w-full"
        pending={start.isPending || start.isSuccess}
        onClick={() => start.mutate()}
      >
        Explore a demo
      </Button>
      <p className="mt-2 text-center text-xs text-muted">Simulated data, no account needed.</p>
    </div>
  );
}
