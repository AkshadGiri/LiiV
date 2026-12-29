import type { Answer, DateRange, Insights, InsightSettings, Report } from '@liiv/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const ANSWERS_KEY = ['insight-questions'];
export const REPORTS_KEY = ['insight-reports'];
export const SETTINGS_KEY = ['insight-settings'];

export const useInsights = (range: DateRange) =>
  useQuery({
    queryKey: ['insights', range],
    queryFn: () => api<Insights>(`/insights?${new URLSearchParams(range).toString()}`),
    placeholderData: keepPreviousData,
  });

export const useAnswers = () =>
  useQuery({ queryKey: ANSWERS_KEY, queryFn: () => api<Answer[]>('/insights/questions') });

export const useReports = () =>
  useQuery({ queryKey: REPORTS_KEY, queryFn: () => api<Report[]>('/insights/reports') });

export const useInsightSettings = () =>
  useQuery({ queryKey: SETTINGS_KEY, queryFn: () => api<InsightSettings>('/insights/settings') });
