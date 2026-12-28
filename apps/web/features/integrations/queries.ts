import { type ImportInfo, type IntegrationInfo, isJobActive } from '@liiv/shared';
import { type QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { invalidateActivityData } from '@/features/activity/invalidate';
import { api } from '@/lib/api';

const POLL_MS = 1_500;
const INTEGRATIONS_KEY = ['integrations'];
const IMPORTS_KEY = ['imports'];

export const runsKey = (id: string) => [...INTEGRATIONS_KEY, id, 'runs'];

export const isSyncing = ({ connection }: IntegrationInfo) =>
  Boolean(connection?.latestRun && isJobActive(connection.latestRun.status));

const anySyncing = (items: IntegrationInfo[] = []) => items.some(isSyncing);
const anyImporting = (items: ImportInfo[] = []) => items.some(({ status }) => isJobActive(status));

export function useIntegrations() {
  const query = useQuery({
    queryKey: INTEGRATIONS_KEY,
    queryFn: () => api<IntegrationInfo[]>('/integrations'),
    refetchInterval: ({ state }) => (anySyncing(state.data) ? POLL_MS : false),
  });
  useRefreshWhenDone(anySyncing(query.data));
  return query;
}

export function useImports() {
  const query = useQuery({
    queryKey: IMPORTS_KEY,
    queryFn: () => api<ImportInfo[]>('/imports'),
    refetchInterval: ({ state }) => (anyImporting(state.data) ? POLL_MS : false),
  });
  useRefreshWhenDone(anyImporting(query.data));
  return query;
}

/** Also refreshes the run history, whose key starts with the same part. */
export const refreshIntegrations = (client: QueryClient) =>
  client.invalidateQueries({ queryKey: INTEGRATIONS_KEY });
export const refreshImports = (client: QueryClient) =>
  client.invalidateQueries({ queryKey: IMPORTS_KEY });

/** Reloads the dashboards once background work has finished. */
function useRefreshWhenDone(active: boolean): void {
  const client = useQueryClient();
  const wasActive = useRef(active);
  useEffect(() => {
    if (wasActive.current && !active) void invalidateActivityData(client);
    wasActive.current = active;
  }, [active, client]);
}
