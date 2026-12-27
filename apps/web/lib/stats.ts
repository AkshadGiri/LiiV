import type { StatKey } from '@liiv/shared';
import { formatDecimal, formatDistance, formatDuration, formatNumber } from './format';

export const STATS: Record<StatKey, { label: string; format: (value: number) => string }> = {
  activeDays: { label: 'Active days', format: formatNumber },
  commits: { label: 'Commits', format: formatNumber },
  pullRequests: { label: 'Pull requests', format: formatNumber },
  linesChanged: { label: 'Lines changed', format: formatNumber },
  workouts: { label: 'Workouts', format: formatNumber },
  activeMinutes: { label: 'Workout time', format: formatDuration },
  distanceMeters: { label: 'Distance', format: formatDistance },
  calories: { label: 'Calories', format: formatNumber },
  nights: { label: 'Nights recorded', format: formatNumber },
  avgSleepMinutes: { label: 'Average sleep', format: formatDuration },
  avgSleepQuality: { label: 'Average quality', format: (value) => `${formatDecimal(value)} / 5` },
  pagesRead: { label: 'Pages read', format: formatNumber },
  readingMinutes: { label: 'Reading time', format: formatDuration },
  readingSessions: { label: 'Sessions', format: formatNumber },
  focusMinutes: { label: 'Focus time', format: formatDuration },
  tasksCompleted: { label: 'Tasks completed', format: formatNumber },
  meetingMinutes: { label: 'Meetings', format: formatDuration },
  learningMinutes: { label: 'Learning', format: formatDuration },
};

/** Describes a change in words, or null when there is nothing to compare with. */
export function describeChange(value: number | null, previous: number | null): string | null {
  if (value === null || previous === null || previous === 0) return null;
  const change = Math.round(((value - previous) / previous) * 100);
  if (change === 0) return 'No change';
  return `${change > 0 ? '+' : '−'}${formatNumber(Math.abs(change))}%`;
}
