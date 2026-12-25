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
