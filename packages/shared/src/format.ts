import type { StatKey } from './analytics';

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

export const formatNumber = (value: number) => number.format(value);
export const formatDecimal = (value: number) => decimal.format(value);
export const formatDistance = (meters: number) => `${decimal.format(meters / 1000)} km`;

export function formatDuration(minutes: number): string {
  const total = Math.round(minutes);
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return `${rest}m`;
  return rest === 0 ? `${number.format(hours)}h` : `${number.format(hours)}h ${rest}m`;
}

/** Formats a calendar date, which has no timezone of its own. */
export function formatDay(date: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`),
  );
}

/** One wording for every statistic, in dashboards and in written insights. */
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
