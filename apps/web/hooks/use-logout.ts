import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';

/** Ends the session, then opens a page for signed-out visitors. */
export function useLogout(destination: '/login' | '/signup') {
  const router = useRouter();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api('/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      queryClient.clear();
      router.replace(destination);
      router.refresh();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}
