import { type ActivityCategory, type ActivityType, TYPE_LABELS } from '@liiv/shared';
import type { TrendMetric } from '@/components/charts/trend-chart';
import { formatDistance, formatDuration, formatNumber } from '@/lib/format';

interface CategoryConfig {
  description: string;
  metrics: [TrendMetric, ...TrendMetric[]];
  breakdown: {
    title: string;
    format: (value: number) => string;
    label?: (raw: string) => string;
  };
  empty: string;
}

const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

const total = (
  label: string,
  key: 'minutes' | 'quantity' | 'count',
  format: (value: number) => string,
  step?: number,
): TrendMetric => ({ label, value: (bucket) => bucket[key], format, form: 'bar', step });

export const CATEGORY_CONFIG: Record<ActivityCategory, CategoryConfig> = {
  CODING: {
    description: 'Commits, pull requests and issues.',
    metrics: [total('Commits', 'quantity', formatNumber)],
    breakdown: { title: 'Commits by repository', format: formatNumber },
    empty: 'Coding activity comes from connected accounts, which this version does not have yet.',
  },
  FITNESS: {
    description: 'Workouts, time and distance.',
    metrics: [
      total('Workout time', 'minutes', formatDuration, 30),
      total('Distance', 'quantity', formatDistance, 1000),
    ],
    breakdown: { title: 'Time by workout', format: formatDuration, label: capitalize },
    empty: 'Record a workout to see your trends.',
  },
  SLEEP: {
    description: 'How long and how well you sleep. A night counts for the day you wake up.',
    metrics: [
      {
        label: 'Average sleep',
        value: ({ minutes, activeDays }) => (activeDays ? minutes / activeDays : null),
        format: formatDuration,
        form: 'line',
        step: 60,
      },
    ],
    breakdown: { title: 'Average by weekday', format: formatDuration },
    empty: 'Record a night to see your trends.',
  },
  READING: {
    description: 'Pages, time and progress through your books.',
    metrics: [
      total('Pages', 'quantity', formatNumber),
      total('Reading time', 'minutes', formatDuration, 30),
    ],
    breakdown: { title: 'Pages by book', format: formatNumber },
    empty: 'Record a reading session to see your trends.',
  },
  PRODUCTIVITY: {
    description: 'Focus, tasks, meetings and learning.',
    metrics: [
      total('Tracked time', 'minutes', formatDuration, 60),
      total('Tasks completed', 'quantity', formatNumber),
    ],
    breakdown: {
      title: 'Time by type',
      format: formatDuration,
      label: (type) => TYPE_LABELS[type as ActivityType] ?? type,
    },
    empty: 'Record a task or focus session to see your trends.',
  },
};
