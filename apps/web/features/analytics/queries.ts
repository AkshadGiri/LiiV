'use client';

import type { ActivityCategory, CategoryAnalytics, DateRange, Overview } from '@liiv/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { granularityFor } from '@/features/range/use-date-range';
import { api } from '@/lib/api';

export function useOverview(range: DateRange) {
  return useQuery({
    queryKey: ['analytics', 'overview', range],
    queryFn: () => api<Overview>(`/analytics/overview?${new URLSearchParams(range).toString()}`),
    placeholderData: keepPreviousData,
  });
}

export function useCategoryAnalytics(category: ActivityCategory, range: DateRange) {
  const query = { ...range, granularity: granularityFor(range) };
  return useQuery({
    queryKey: ['analytics', category, query],
    queryFn: () =>
      api<CategoryAnalytics>(
        `/analytics/categories/${category}?${new URLSearchParams(query).toString()}`,
      ),
    placeholderData: keepPreviousData,
  });
}
