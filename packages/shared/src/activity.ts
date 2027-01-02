import { z } from 'zod';

export const ACTIVITY_CATEGORIES = [
  'CODING',
  'FITNESS',
  'SLEEP',
  'READING',
  'PRODUCTIVITY',
] as const;
export const activityCategorySchema = z.enum(ACTIVITY_CATEGORIES);
export type ActivityCategory = z.infer<typeof activityCategorySchema>;

export const ACTIVITY_TYPES = [
  'COMMIT',
  'PULL_REQUEST',
  'ISSUE',
  'WORKOUT',
  'SLEEP',
  'READING_SESSION',
  'TASK_COMPLETED',
  'FOCUS_SESSION',
  'MEETING',
  'LEARNING_SESSION',
] as const;
export const activityTypeSchema = z.enum(ACTIVITY_TYPES);
export type ActivityType = z.infer<typeof activityTypeSchema>;

export const CATEGORY_BY_TYPE: Record<ActivityType, ActivityCategory> = {
  COMMIT: 'CODING',
  PULL_REQUEST: 'CODING',
  ISSUE: 'CODING',
  WORKOUT: 'FITNESS',
  SLEEP: 'SLEEP',
  READING_SESSION: 'READING',
  TASK_COMPLETED: 'PRODUCTIVITY',
  FOCUS_SESSION: 'PRODUCTIVITY',
  MEETING: 'PRODUCTIVITY',
  LEARNING_SESSION: 'PRODUCTIVITY',
};

export const CATEGORY_LABELS: Record<ActivityCategory, string> = {
  CODING: 'Coding',
  FITNESS: 'Fitness',
  SLEEP: 'Sleep',
  READING: 'Reading',
  PRODUCTIVITY: 'Productivity',
};

export const TYPE_LABELS: Record<ActivityType, string> = {
  COMMIT: 'Commit',
  PULL_REQUEST: 'Pull request',
  ISSUE: 'Issue',
  WORKOUT: 'Workout',
  SLEEP: 'Sleep',
  READING_SESSION: 'Reading session',
  TASK_COMPLETED: 'Completed task',
  FOCUS_SESSION: 'Focus session',
  MEETING: 'Meeting',
  LEARNING_SESSION: 'Learning session',
};

// ─── Manual entries ──────────────────────────────────────────────────────────

const MAX_MINUTES = 24 * 60;
const label = (max = 200) => z.string().trim().min(1, 'Required').max(max);
const optionalLabel = z
  .string()
  .trim()
  .max(120)
  .transform((value) => value || undefined)
  .optional();
const minutes = z.number('Enter a number').int().min(1, 'At least 1 minute').max(MAX_MINUTES);
const amount = (max: number) => z.number('Enter a number').int().min(0).max(max);
const startedAt = z.iso.datetime({ offset: true });

export const WORKOUT_TYPES = ['run', 'walk', 'cycle', 'swim', 'strength', 'yoga', 'other'] as const;

/** Entries people record by hand. Coding and meetings come from integrations. */
export const createActivitySchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('WORKOUT'),
    startedAt,
    durationMinutes: minutes,
    workoutType: z.enum(WORKOUT_TYPES),
    distanceMeters: amount(1_000_000).optional(),
    calories: amount(20_000).optional(),
  }),
  z.object({
    type: z.literal('SLEEP'),
    startedAt,
    durationMinutes: minutes,
    quality: z.number().int().min(1).max(5).optional(),
  }),
  z.object({
    type: z.literal('READING_SESSION'),
    startedAt,
    durationMinutes: minutes.optional(),
    bookTitle: label(),
    author: optionalLabel,
    totalPages: z.number('Enter a number').int().min(1).max(20_000).optional(),
    pagesRead: amount(5_000),
    finished: z.boolean().default(false),
  }),
  z.object({
    type: z.literal('TASK_COMPLETED'),
    startedAt,
    title: label(),
    project: optionalLabel,
  }),
  z.object({
    type: z.literal('FOCUS_SESSION'),
    startedAt,
    durationMinutes: minutes,
    title: label(),
    project: optionalLabel,
  }),
  z.object({
    type: z.literal('LEARNING_SESSION'),
    startedAt,
    durationMinutes: minutes,
    title: label(),
    project: optionalLabel,
  }),
]);
export type CreateActivityInput = z.infer<typeof createActivitySchema>;

// ─── Reading back ────────────────────────────────────────────────────────────

export const activitySchema = z.object({
  id: z.string(),
  type: activityTypeSchema,
  category: activityCategorySchema,
  title: z.string(),
  url: z.string().nullable(),
  source: z.object({ id: z.string(), name: z.string(), isSimulated: z.boolean() }),
  occurredAt: z.string(),
  startedAt: z.string().nullable(),
  endedAt: z.string().nullable(),
  durationMinutes: z.number().nullable(),
  details: z.record(z.string(), z.union([z.string(), z.number(), z.null()])),
});
export type ActivityItem = z.infer<typeof activitySchema>;

const calendarDate = z.iso.date();

/** Query strings: `?category=CODING&category=SLEEP` or `?category=CODING`. */
const list = <T extends z.ZodType>(item: T) =>
  z.preprocess(
    (value) => (value === undefined || Array.isArray(value) ? value : [value]),
    z.array(item).max(20).optional(),
  );

export const recordListFields = {
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  from: calendarDate.optional(),
  to: calendarDate.optional(),
  sort: z.enum(['newest', 'oldest']).default('newest'),
};

export const listActivitiesSchema = z
  .object({
    ...recordListFields,
    category: list(activityCategorySchema),
    type: list(activityTypeSchema),
    search: z.string().trim().max(100).optional(),
  })
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    message: 'must not be after "to"',
    path: ['from'],
  });
export type ListActivitiesQuery = z.infer<typeof listActivitiesSchema>;

export const BOOK_STATUSES = ['PLANNED', 'READING', 'FINISHED'] as const;
export const bookStatusSchema = z.enum(BOOK_STATUSES);
export type BookStatus = z.infer<typeof bookStatusSchema>;

export const bookSchema = z.object({
  id: z.string(),
  title: z.string(),
  author: z.string(),
  status: bookStatusSchema,
  totalPages: z.number().nullable(),
  pagesRead: z.number(),
  lastReadAt: z.string().nullable(),
});
export type BookProgress = z.infer<typeof bookSchema>;
