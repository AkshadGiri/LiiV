import { randomUUID } from 'node:crypto';
import { addDays, CATEGORY_BY_TYPE, localDate, zonedTimeToInstant } from '@liiv/shared';
import type { Prisma } from '@prisma/client';

export const DEMO_DAYS = 200;

export interface DemoData {
  books: Prisma.BookCreateManyInput[];
  activities: Prisma.ActivityCreateManyInput[];
  coding: Prisma.CodingActivityCreateManyInput[];
  fitness: Prisma.FitnessActivityCreateManyInput[];
  sleep: Prisma.SleepRecordCreateManyInput[];
  reading: Prisma.ReadingSessionCreateManyInput[];
  focus: Prisma.FocusSessionCreateManyInput[];
  productivity: Prisma.ProductivityRecordCreateManyInput[];
}

const REPOSITORIES = ['atlas-api', 'atlas-web', 'dotfiles', 'pixel-garden'];
const COMMITS = [
  'Add pagination to search results',
  'Fix flaky upload test',
  'Refactor session handling',
  'Update dependencies',
  'Handle empty state in reports',
  'Improve query performance',
  'Document deployment steps',
  'Remove unused feature flag',
];
const PULL_REQUESTS = ['Search filters', 'Faster dashboard queries', 'Accessible dialogs'];
const TASKS = [
  'Review design proposal',
  'Prepare sprint notes',
  'Reply to support questions',
  'Plan next milestone',
  'Update onboarding guide',
  'Book travel',
];
const FOCUS = ['API design', 'Search feature', 'Writing', 'Bug triage'];
const MEETINGS = ['Team stand-up', 'Design review', 'One-to-one', 'Sprint planning'];
const LEARNING = ['PostgreSQL indexing course', 'Spanish practice', 'Systems design reading'];
const WORKOUTS = [
  { type: 'run', minutes: 32, metersPerMinute: 175, caloriesPerMinute: 11 },
  { type: 'strength', minutes: 45, metersPerMinute: 0, caloriesPerMinute: 6 },
  { type: 'cycle', minutes: 55, metersPerMinute: 400, caloriesPerMinute: 8 },
  { type: 'walk', minutes: 40, metersPerMinute: 85, caloriesPerMinute: 4 },
];
const BOOKS = [
  { title: 'Middlemarch', author: 'George Eliot', totalPages: 880 },
  { title: 'The Time Machine', author: 'H. G. Wells', totalPages: 118 },
  { title: 'Frankenstein', author: 'Mary Shelley', totalPages: 280 },
  { title: 'Walden', author: 'Henry David Thoreau', totalPages: 352 },
  { title: 'Moby-Dick', author: 'Herman Melville', totalPages: 720 },
  { title: 'Don Quixote', author: 'Miguel de Cervantes', totalPages: 940 },
  { title: 'Persuasion', author: 'Jane Austen', totalPages: 250 },
];

/** Mulberry32: small and seedable, so the demo looks the same every time. */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Simulates a plausible history for one demo workspace, up to the current moment. */
export function generateDemoData(userId: string, timezone: string, now: Date): DemoData {
  const random = createRandom(20);
  const chance = (probability: number) => random() < probability;
  const between = (min: number, max: number) => Math.floor(min + random() * (max - min + 1));
  const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)]!;

  const data: DemoData = {
    books: BOOKS.map((book) => ({ ...book, id: randomUUID(), userId, status: 'PLANNED' })),
    activities: [],
    coding: [],
    fitness: [],
    sleep: [],
    reading: [],
    focus: [],
    productivity: [],
  };

  /** Adds a record unless it would lie in the future. Returns its ID when added. */
  const add = (
    type: keyof typeof CATEGORY_BY_TYPE,
    title: string,
    day: string,
    minuteOfDay: number,
    durationMinutes?: number,
  ): string | null => {
    const clock = [Math.floor(minuteOfDay / 60), minuteOfDay % 60]
      .map((part) => String(part).padStart(2, '0'))
      .join(':');
    const startedAt = zonedTimeToInstant(`${day}T${clock}`, timezone);
    const endedAt = new Date(startedAt.getTime() + (durationMinutes ?? 0) * 60_000);
    if (endedAt > now) return null;
    const id = randomUUID();
    data.activities.push({
      id,
      userId,
      sourceId: 'demo',
      type,
      category: CATEGORY_BY_TYPE[type],
      title,
      occurredAt: type === 'SLEEP' ? endedAt : startedAt,
      startedAt,
      endedAt,
      durationMinutes,
    });
    return id;
  };

  let bookIndex = 0;
  let pagesIntoBook = 0;
  const today = localDate(now, timezone);

  for (let offset = DEMO_DAYS - 1; offset >= 0; offset--) {
    const day = addDays(today, -offset);
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
    const isWeekend = weekday === 0 || weekday === 6;
    const progress = 1 - offset / DEMO_DAYS;

    const slept = between(385, 470) + (isWeekend ? 45 : 0);
    const sleepId = add('SLEEP', 'Sleep', addDays(day, -1), between(1350, 1430), slept);
    if (sleepId) {
      data.sleep.push({
        activityId: sleepId,
        quality: Math.min(5, Math.max(2, Math.round((slept - 300) / 45))),
        deepMinutes: Math.round(slept * 0.18),
        remMinutes: Math.round(slept * 0.22),
        awakeMinutes: between(5, 30),
      });
    }

    if (chance(isWeekend ? 0.3 : 0.85)) {
      const commits = between(1, 3 + Math.round(progress * 4));
      for (let i = 0; i < commits; i++) {
        const id = add('COMMIT', pick(COMMITS), day, between(560, 1130));
        if (id) {
          data.coding.push({
            activityId: id,
            repository: pick(REPOSITORIES),
            additions: between(3, 160),
            deletions: between(0, 70),
          });
        }
      }
      if (chance(0.22)) {
        const id = add('PULL_REQUEST', pick(PULL_REQUESTS), day, between(700, 1100));
        if (id) {
          data.coding.push({ activityId: id, repository: pick(REPOSITORIES), state: 'merged' });
        }
      }
    }

    if (chance(0.42 + progress * 0.15)) {
      const workout = pick(WORKOUTS);
      const minutes = workout.minutes + between(-8, 12);
      const title = workout.type.charAt(0).toUpperCase() + workout.type.slice(1);
      const id = add('WORKOUT', title, day, between(1080, 1160), minutes);
      if (id) {
        data.fitness.push({
          activityId: id,
          workoutType: workout.type,
          distanceMeters: workout.metersPerMinute ? minutes * workout.metersPerMinute : null,
          calories: minutes * workout.caloriesPerMinute,
          avgHeartRate: between(105, 158),
        });
      }
    }

    const book = data.books[bookIndex];
    if (book && chance(0.62)) {
      const pages = Math.min(between(10, 34), book.totalPages! - pagesIntoBook);
      const id = add('READING_SESSION', book.title, day, between(1210, 1270), pages * 2);
      if (id) {
        data.reading.push({ activityId: id, bookId: book.id, pagesRead: pages });
        pagesIntoBook += pages;
        book.status = 'READING';
        if (pagesIntoBook >= book.totalPages!) {
          book.status = 'FINISHED';
          book.finishedAt = zonedTimeToInstant(`${day}T22:00`, timezone);
          bookIndex += 1;
          pagesIntoBook = 0;
        }
      }
    }

    if (!isWeekend) {
      for (let i = between(0, 2); i > 0; i--) {
        const id = add('FOCUS_SESSION', pick(FOCUS), day, between(540, 960), between(25, 90));
        if (id) data.focus.push({ activityId: id, interruptions: between(0, 3) });
      }
      for (let i = between(0, 3); i > 0; i--) {
        const id = add('TASK_COMPLETED', pick(TASKS), day, between(560, 1080));
        if (id) data.productivity.push({ activityId: id });
      }
      if (chance(0.6)) {
        const id = add('MEETING', pick(MEETINGS), day, between(570, 900), pick([15, 30, 45, 60]));
        if (id) data.productivity.push({ activityId: id, attendeeCount: between(2, 8) });
      }
    }
    if (chance(0.25)) {
      const id = add('LEARNING_SESSION', pick(LEARNING), day, between(1140, 1200), between(20, 60));
      if (id) data.productivity.push({ activityId: id });
    }
  }
  return data;
}
