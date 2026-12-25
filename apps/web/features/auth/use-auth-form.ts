'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';

/** Posts credentials, then enters the app with a clean cache. */
export function useStartSession<T>(path: '/auth/login' | '/auth/signup') {
  const router = useRouter();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: T) => api(path, { method: 'POST', body }),
    onSuccess: () => {
      queryClient.clear();
      router.replace('/overview');
      router.refresh();
    },
  });
}
