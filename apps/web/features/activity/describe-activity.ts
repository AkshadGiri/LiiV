import type { ActivityItem } from '@liiv/shared';
import { TYPE_LABELS } from '@liiv/shared';
import { formatDistance, formatDuration, formatNumber } from '@/lib/format';

/** The facts shown under an activity title, most identifying first. */
export function describeActivity({ type, title, durationMinutes, details }: ActivityItem): string {
  const { repository, additions, deletions, state, project, attendeeCount } = details;
  const { distanceMeters, calories, quality, pagesRead, author } = details;
  const text = (value: unknown) => (typeof value === 'string' && value ? value : null);
  const numeric = (value: unknown, format: (value: number) => string) =>
    typeof value === 'number' ? format(value) : null;
  return [
    TYPE_LABELS[type] === title ? null : TYPE_LABELS[type],
    text(repository),
    text(state),
    typeof additions === 'number' && typeof deletions === 'number'
      ? `+${additions} −${deletions}`
      : null,
    text(author),
    text(project),
    numeric(pagesRead, (value) => `${formatNumber(value)} pages`),
    durationMinutes ? formatDuration(durationMinutes) : null,
    numeric(distanceMeters, formatDistance),
    numeric(calories, (value) => `${formatNumber(value)} kcal`),
    numeric(quality, (value) => `Quality ${value} / 5`),
    numeric(attendeeCount, (value) => `${value} people`),
  ]
    .filter(Boolean)
    .join(' · ');
}
