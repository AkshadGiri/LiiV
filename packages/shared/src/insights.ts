import { z } from 'zod';
import { activityCategorySchema } from './activity';
import { statSchema } from './analytics';

/** Questions and new reports per user and day. */
export const INSIGHT_DAILY_LIMIT = 50;

const rangeSchema = z.object({ from: z.string(), to: z.string() });

export const findingSchema = z.object({
  id: z.string(),
  /** A relationship says that two things go together, never that one causes the other. */
  kind: z.enum(['consistency', 'change', 'pattern', 'relationship']),
  categories: z.array(activityCategorySchema),
  title: z.string(),
  detail: z.string(),
});
export type Finding = z.infer<typeof findingSchema>;

/** Where the records behind an insight came from. */
export const insightSourceSchema = z.object({
  category: activityCategorySchema,
  name: z.string(),
  records: z.number(),
});
export type InsightSource = z.infer<typeof insightSourceSchema>;

export const insightsSchema = z.object({
  range: rangeSchema,
  previousRange: rangeSchema,
  findings: z.array(findingSchema),
  sources: z.array(insightSourceSchema),
});
export type Insights = z.infer<typeof insightsSchema>;

/** Who chose the words. The numbers always come from LiiV's own calculations. */
const writerFields = {
  writtenBy: z.enum(['rules', 'model']),
  model: z.string().nullable(),
  /** The model was asked, but failed or said something that the records do not support. */
  modelRejected: z.boolean(),
};

export const askSchema = z.object({
  question: z.string().trim().min(3, 'Ask a longer question').max(300),
});
export type AskInput = z.infer<typeof askSchema>;

export const answerContentSchema = z.object({
  answer: z.string(),
  range: rangeSchema,
  sources: z.array(insightSourceSchema),
  ...writerFields,
});
export type AnswerContent = z.infer<typeof answerContentSchema>;
export const answerSchema = answerContentSchema.extend({
  id: z.string(),
  question: z.string(),
  createdAt: z.string(),
});
export type Answer = z.infer<typeof answerSchema>;

export const reportContentSchema = insightsSchema.extend({
  summary: z.string(),
  /** The main statistic of each category. */
  stats: z.array(statSchema),
  ...writerFields,
});
export type ReportContent = z.infer<typeof reportContentSchema>;
export const reportSchema = reportContentSchema.extend({ id: z.string(), createdAt: z.string() });
export type Report = z.infer<typeof reportSchema>;

export const insightSettingsSchema = z.object({
  /** The configured local model, or null when the server has none. */
  model: z.string().nullable(),
  /** Whether this user lets the model see calculated results. Off by default. */
  useModel: z.boolean(),
});
export type InsightSettings = z.infer<typeof insightSettingsSchema>;
export const updateInsightSettingsSchema = z.object({ useModel: z.boolean() });
