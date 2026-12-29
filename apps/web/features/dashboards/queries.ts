import type { Dashboard } from '@liiv/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const DASHBOARDS_KEY = ['dashboards'];
export const dashboardKey = (id: string) => [...DASHBOARDS_KEY, id];

export const useDashboards = () =>
  useQuery({ queryKey: DASHBOARDS_KEY, queryFn: () => api<Dashboard[]>('/dashboards') });

export const useDashboard = (id: string) =>
  useQuery({
    queryKey: dashboardKey(id),
    queryFn: () => api<Dashboard>(`/dashboards/${encodeURIComponent(id)}`),
  });
