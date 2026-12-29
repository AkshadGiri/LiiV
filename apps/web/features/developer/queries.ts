import type { ApiKeyInfo, ApiUsage, DeliveryInfo, WebhookInfo } from '@liiv/shared';
import { type QueryClient, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

const USAGE_POLL_MS = 3_000;
const DEVELOPER_KEY = ['developer'];

// Programs use keys while the portal is open, so its numbers are never taken from the cache alone.
export const useApiKeys = () =>
  useQuery({
    queryKey: [...DEVELOPER_KEY, 'keys'],
    queryFn: () => api<ApiKeyInfo[]>('/developer/keys'),
    staleTime: 0,
  });

export const useApiUsage = () =>
  useQuery({
    queryKey: [...DEVELOPER_KEY, 'usage'],
    queryFn: () => api<ApiUsage>('/developer/usage'),
    staleTime: 0,
    // A request is recorded just after its response, so the first answer can miss the latest one.
    refetchInterval: USAGE_POLL_MS,
  });

export const useWebhooks = () =>
  useQuery({
    queryKey: [...DEVELOPER_KEY, 'webhooks'],
    queryFn: () => api<WebhookInfo[]>('/developer/webhooks'),
    staleTime: 0,
  });

export const useDeliveries = (id: string) =>
  useQuery({
    queryKey: [...DEVELOPER_KEY, 'webhooks', id, 'deliveries'],
    queryFn: () => api<DeliveryInfo[]>(`/developer/webhooks/${id}/deliveries`),
    staleTime: 0,
    refetchInterval: USAGE_POLL_MS,
  });

export const refreshDeveloper = (client: QueryClient) =>
  client.invalidateQueries({ queryKey: DEVELOPER_KEY });
