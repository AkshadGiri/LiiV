import { z } from 'zod';

export const notificationSchema = z.object({
  id: z.string(),
  tone: z.enum(['info', 'problem']),
  title: z.string(),
  detail: z.string(),
  /** Where to act on it, inside the web app. */
  href: z.string(),
  read: z.boolean(),
  createdAt: z.string(),
});
export type NotificationInfo = z.infer<typeof notificationSchema>;

export const notificationsSchema = z.object({
  unread: z.number(),
  items: z.array(notificationSchema),
});
export type Notifications = z.infer<typeof notificationsSchema>;
