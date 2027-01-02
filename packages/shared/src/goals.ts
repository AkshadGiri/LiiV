import { z } from 'zod';
import { type ActivityCategory, activityCategorySchema } from './activity';
import type { StatKey } from './analytics';

/** Categories that expose additive weekly statistics. */
export const GOAL_CATEGORIES = ['CODING', 'FITNESS', 'READING', 'PRODUCTIVITY'] as const;

/** Additive weekly goal statistics per category (excludes averages and streaks). */
export const ADDITIVE_GOAL_STATS: Record<ActivityCategory, readonly StatKey[]> = {
  CODING: ['commits', 'pullRequests', 'linesChanged'],
  FITNESS: ['activeMinutes', 'workouts', 'distanceMeters', 'calories'],
  SLEEP: [],
  READING: ['pagesRead', 'readingMinutes', 'readingSessions'],
  PRODUCTIVITY: ['focusMinutes', 'tasksCompleted', 'meetingMinutes', 'learningMinutes'],
};

export const GOAL_STAT_KEYS = [
  'commits',
  'pullRequests',
  'linesChanged',
  'activeMinutes',
  'workouts',
  'distanceMeters',
  'calories',
  'pagesRead',
  'readingMinutes',
  'readingSessions',
  'focusMinutes',
  'tasksCompleted',
  'meetingMinutes',
  'learningMinutes',
] as const;

export type GoalStatKey = (typeof GOAL_STAT_KEYS)[number];
export const goalStatKeySchema = z.enum(GOAL_STAT_KEYS);

export function isAdditiveGoalStat(category: ActivityCategory, stat: StatKey): boolean {
  return ADDITIVE_GOAL_STATS[category].includes(stat);
}

const targetSchema = z.coerce
  .number()
  .finite('Enter a valid target')
  .int('Enter a whole number')
  .min(1, 'Target must be at least 1')
  .max(1_000_000, 'Target must be 1,000,000 or less');

export const createGoalSchema = z
  .object({
    category: activityCategorySchema,
    stat: goalStatKeySchema,
    target: targetSchema,
  })
  .refine(({ category, stat }) => isAdditiveGoalStat(category, stat), {
    message: 'Stat is not an additive weekly metric for this category',
    path: ['stat'],
  });
export type CreateGoalInput = z.infer<typeof createGoalSchema>;

export const updateGoalSchema = z.object({
  target: targetSchema,
});
export type UpdateGoalInput = z.infer<typeof updateGoalSchema>;

export const goalSchema = z.object({
  id: z.string(),
  category: activityCategorySchema,
  stat: goalStatKeySchema,
  target: z.number(),
  current: z.number(),
  weekStart: z.string(),
  weekEnd: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Goal = z.infer<typeof goalSchema>;
