import {
  type ActivityCategory,
  CATEGORY_BY_TYPE,
  type CreateActivityInput,
  createActivitySchema,
  zonedTimeToInstant,
} from '@liiv/shared';

export type EntryType = CreateActivityInput['type'];

export const ENTRY_TYPES: EntryType[] = [
  'WORKOUT',
  'SLEEP',
  'READING_SESSION',
  'TASK_COMPLETED',
  'FOCUS_SESSION',
  'LEARNING_SESSION',
];

export const entryTypesFor = (category?: ActivityCategory) =>
  category ? ENTRY_TYPES.filter((type) => CATEGORY_BY_TYPE[type] === category) : ENTRY_TYPES;

type Result =
  { ok: true; input: CreateActivityInput } | { ok: false; errors: Record<string, string> };

/** Turns form fields into a validated request. Times are wall-clock times in `timezone`. */
export function parseEntry(type: EntryType, form: FormData, timezone: string): Result {
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === 'string' ? value.trim() : '';
  };
  const number = (name: string, factor = 1) =>
    text(name) === '' ? undefined : Math.round(Number(text(name)) * factor);

  if (!text('startedAt')) return { ok: false, errors: { startedAt: 'Choose a date and time' } };
  const start = zonedTimeToInstant(text('startedAt'), timezone);
  let durationMinutes = number('durationMinutes');
  if (type === 'SLEEP') {
    if (!text('endedAt')) return { ok: false, errors: { endedAt: 'Choose a date and time' } };
    const end = zonedTimeToInstant(text('endedAt'), timezone);
    durationMinutes = Math.round((end.getTime() - start.getTime()) / 60_000);
    if (durationMinutes < 1 || durationMinutes > 24 * 60) {
      return { ok: false, errors: { endedAt: 'Must be within 24 hours after falling asleep' } };
    }
  }
  const parsed = createActivitySchema.safeParse({
    type,
    startedAt: start.toISOString(),
    durationMinutes,
    title: text('title'),
    project: text('project'),
    workoutType: text('workoutType'),
    distanceMeters: number('distanceKm', 1000),
    calories: number('calories'),
    quality: number('quality'),
    bookTitle: text('bookTitle'),
    author: text('author'),
    totalPages: number('totalPages'),
    pagesRead: number('pagesRead'),
    finished: form.get('finished') === 'on',
  });
  if (parsed.success) return { ok: true, input: parsed.data };
  const errors: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const field = String(issue.path[0]);
    errors[field === 'distanceMeters' ? 'distanceKm' : field] ??= issue.message;
  }
  return { ok: false, errors };
}
