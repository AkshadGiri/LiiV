import { z } from 'zod';
import { type ActivityCategory, activityCategorySchema } from './activity';
import { daysBetween } from './time';

export const MAX_RANGE_DAYS = 366;

export const GRANULARITIES = ['day', 'week', 'month'] as const;
export const granularitySchema = z.enum(GRANULARITIES);
export type Granularity = z.infer<typeof granularitySchema>;

const dates = z.object({ from: z.iso.date(), to: z.iso.date() });
export const checkRange = ({ from, to }: z.infer<typeof dates>, ctx: z.RefinementCtx) => {
  const length = daysBetween(from, to) + 1;
  if (length < 1)
    ctx.addIssue({ code: 'custom', path: ['from'], message: 'must not be after "to"' });
  if (length > MAX_RANGE_DAYS) {
    ctx.addIssue({ code: 'custom', path: ['to'], message: `at most ${MAX_RANGE_DAYS} days` });
  }
};
/** Inclusive calendar dates in the account's timezone. */
export const dateRangeSchema = dates.superRefine(checkRange);
export type DateRange = z.infer<typeof dateRangeSchema>;

export const categoryQuerySchema = dates
  .extend({ granularity: granularitySchema.default('day') })
  .superRefine(checkRange);
export type CategoryQuery = z.infer<typeof categoryQuerySchema>;

/** Every statistic the API reports. The key implies its unit. */
export const STAT_KEYS = [
  'activeDays',
  'commits',
  'pullRequests',
  'linesChanged',
  'workouts',
  'activeMinutes',
  'distanceMeters',
  'calories',
  'nights',
  'avgSleepMinutes',
  'avgSleepQuality',
  'pagesRead',
  'readingMinutes',
  'readingSessions',
  'focusMinutes',
  'tasksCompleted',
  'meetingMinutes',
  'learningMinutes',
] as const;
export type StatKey = (typeof STAT_KEYS)[number];

/** The order in which statistics are shown for each category. */
export const CATEGORY_STATS: Record<ActivityCategory, StatKey[]> = {
  CODING: ['commits', 'activeDays', 'pullRequests', 'linesChanged'],
  FITNESS: ['activeMinutes', 'workouts', 'distanceMeters', 'calories'],
  SLEEP: ['avgSleepMinutes', 'avgSleepQuality', 'nights'],
  READING: ['pagesRead', 'readingMinutes', 'readingSessions', 'activeDays'],
  PRODUCTIVITY: ['focusMinutes', 'tasksCompleted', 'meetingMinutes', 'learningMinutes'],
};

/** `value` is null when nothing was recorded that could answer it, which is not the same as zero. */
export const statSchema = z.object({
  key: z.enum(STAT_KEYS),
  value: z.number().nullable(),
  previous: z.number().nullable(),
});
export type Stat = z.infer<typeof statSchema>;

const rangesSchema = { range: dates, previousRange: dates };

export const overviewSchema = z.object({
  ...rangesSchema,
  totalActivities: z.object({ value: z.number(), previous: z.number() }),
  consistency: z.object({
    activeDays: z.number(),
    totalDays: z.number(),
    /** Consecutive days with any record, ending today or yesterday. */
    currentStreak: z.number(),
    longestStreak: z.number(),
  }),
  highlights: z.array(statSchema),
  /** One entry per day; every category is present, with zero when nothing was recorded. */
  daily: z.array(
    z.object({ date: z.string(), counts: z.record(activityCategorySchema, z.number()) }),
  ),
});
export type Overview = z.infer<typeof overviewSchema>;

export const bucketSchema = z.object({
  /** First day of the bucket. Weeks start on Monday. */
  start: z.string(),
  count: z.number(),
  minutes: z.number(),
  /** Commits, metres, quality points, pages or completed tasks, depending on the category. */
  quantity: z.number(),
  activeDays: z.number(),
});
export type Bucket = z.infer<typeof bucketSchema>;

export const categoryAnalyticsSchema = z.object({
  ...rangesSchema,
  category: activityCategorySchema,
  granularity: granularitySchema,
  stats: z.array(statSchema),
  series: z.array(bucketSchema),
  breakdown: z.array(z.object({ label: z.string(), value: z.number() })),
});
export type CategoryAnalytics = z.infer<typeof categoryAnalyticsSchema>;
