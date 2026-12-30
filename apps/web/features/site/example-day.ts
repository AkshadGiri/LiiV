import type { ActivityItem } from '@liiv/shared';

type Entry = Pick<ActivityItem, 'type' | 'category' | 'title' | 'details'> & {
  source: 'csv' | 'github' | 'google_calendar' | 'manual';
  start: string;
  /** Left out for things that happen at one moment, such as a commit. */
  end?: string;
};

const SOURCES = {
  csv: 'CSV import',
  github: 'GitHub',
  google_calendar: 'Google Calendar',
  manual: 'Manual entry',
};

const ENTRIES: Entry[] = [
  {
    type: 'SLEEP',
    category: 'SLEEP',
    title: 'Sleep',
    source: 'csv',
    start: '2026-03-09T23:12:00.000Z',
    end: '2026-03-10T06:48:00.000Z',
    details: { quality: 4, deepMinutes: 82, remMinutes: 104, awakeMinutes: 13 },
  },
  {
    type: 'WORKOUT',
    category: 'FITNESS',
    title: 'Morning run',
    source: 'csv',
    start: '2026-03-10T07:15:00.000Z',
    end: '2026-03-10T07:52:00.000Z',
    details: {
      workoutType: 'run',
      distanceMeters: 6200,
      calories: 410,
      avgHeartRate: 152,
      steps: null,
    },
  },
  {
    type: 'FOCUS_SESSION',
    category: 'PRODUCTIVITY',
    title: 'Focus time',
    source: 'google_calendar',
    start: '2026-03-10T09:00:00.000Z',
    end: '2026-03-10T11:00:00.000Z',
    details: { project: null, interruptions: 0 },
  },
  {
    type: 'COMMIT',
    category: 'CODING',
    title: 'Handle empty state in reports',
    source: 'github',
    start: '2026-03-10T10:42:00.000Z',
    details: {
      repository: 'pixel-garden',
      reference: '4f1c9ab',
      additions: 135,
      deletions: 34,
      state: null,
    },
  },
  {
    type: 'MEETING',
    category: 'PRODUCTIVITY',
    title: 'Planning',
    source: 'google_calendar',
    start: '2026-03-10T14:00:00.000Z',
    end: '2026-03-10T14:45:00.000Z',
    details: { project: null, attendeeCount: 4 },
  },
  {
    type: 'PULL_REQUEST',
    category: 'CODING',
    title: 'Faster weekly report',
    source: 'github',
    start: '2026-03-10T16:20:00.000Z',
    details: {
      repository: 'pixel-garden',
      reference: '#218',
      additions: 260,
      deletions: 91,
      state: 'merged',
    },
  },
  {
    type: 'READING_SESSION',
    category: 'READING',
    title: 'Don Quixote',
    source: 'manual',
    start: '2026-03-10T21:10:00.000Z',
    end: '2026-03-10T22:05:00.000Z',
    details: { bookTitle: 'Don Quixote', author: 'Miguel de Cervantes', pagesRead: 28 },
  },
];

/** An invented day in the exact shape the public API returns. A test checks it against the contract. */
export const EXAMPLE_DAY: ActivityItem[] = ENTRIES.map(
  ({ source, start, end = start, type, category, title, details }, index) => ({
    id: `00000000-0000-4000-8000-00000000000${index + 1}`,
    type,
    category,
    title,
    url: null,
    source: { id: source, name: SOURCES[source], isSimulated: false },
    occurredAt: type === 'SLEEP' ? end : start,
    startedAt: start,
    endedAt: end,
    durationMinutes:
      end === start ? null : (new Date(end).getTime() - new Date(start).getTime()) / 60_000,
    details,
  }),
);

const DAY_START = new Date('2026-03-10T00:00:00.000Z').getTime();
const DAY_MS = 24 * 60 * 60 * 1000;

/** Position within the day, in percent. A night that began the evening before starts at zero. */
export function placement({ startedAt, endedAt, occurredAt }: ActivityItem) {
  const at = (iso: string) => Math.max(0, ((new Date(iso).getTime() - DAY_START) / DAY_MS) * 100);
  const left = at(startedAt ?? occurredAt);
  return { left, width: at(endedAt ?? occurredAt) - left };
}
