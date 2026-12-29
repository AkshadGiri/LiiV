import { z } from 'zod';
import { activityCategorySchema } from './activity';
import { CATEGORY_STATS, STAT_KEYS } from './analytics';

export const MAX_DASHBOARDS = 10;
export const MAX_WIDGETS = 12;

const id = z.string().min(1).max(40);
export const widgetSchema = z.discriminatedUnion('type', [
  z
    .object({
      id,
      type: z.literal('stat'),
      category: activityCategorySchema,
      stat: z.enum(STAT_KEYS),
    })
    .refine(({ category, stat }) => CATEGORY_STATS[category].includes(stat), {
      message: 'does not belong to this category',
      path: ['stat'],
    }),
  z.object({ id, type: z.literal('trend'), category: activityCategorySchema }),
  z.object({ id, type: z.literal('breakdown'), category: activityCategorySchema }),
  /** Null counts the records of every category. */
  z.object({ id, type: z.literal('calendar'), category: activityCategorySchema.nullable() }),
  z.object({ id, type: z.literal('findings') }),
]);
export type Widget = z.infer<typeof widgetSchema>;
export type WidgetType = Widget['type'];

export const widgetsSchema = z
  .array(widgetSchema)
  .max(MAX_WIDGETS, `Use at most ${MAX_WIDGETS} widgets`)
  .refine((widgets) => new Set(widgets.map((widget) => widget.id)).size === widgets.length, {
    message: 'IDs must be unique',
  });

const name = z.string().trim().min(1, 'Enter a name').max(60);
export const createDashboardSchema = z.object({ name });
export const saveDashboardSchema = z.object({ name, widgets: widgetsSchema });
export type SaveDashboardInput = z.infer<typeof saveDashboardSchema>;

export const dashboardSchema = z.object({
  id: z.string(),
  name: z.string(),
  widgets: z.array(widgetSchema),
  updatedAt: z.string(),
});
export type Dashboard = z.infer<typeof dashboardSchema>;
