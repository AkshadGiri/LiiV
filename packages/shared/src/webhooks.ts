import { z } from 'zod';

export const MAX_WEBHOOKS = 5;
/** How long deliveries are kept. */
export const DELIVERY_LOG_DAYS = 30;

export const WEBHOOK_EVENTS = [
  'activity.created',
  'import.completed',
  'sync.completed',
  'sync.failed',
  'report.created',
] as const;
export const webhookEventSchema = z.enum(WEBHOOK_EVENTS);
export type WebhookEvent = z.infer<typeof webhookEventSchema>;

export const WEBHOOK_EVENT_LABELS: Record<WebhookEvent, string> = {
  'activity.created': 'You add an entry by hand',
  'import.completed': 'A CSV import finishes',
  'sync.completed': 'A sync finishes',
  'sync.failed': 'A sync fails',
  'report.created': 'A weekly report is written',
};

export const createWebhookSchema = z.object({
  url: z
    .url({ protocol: /^https?$/, error: 'Enter a full address, such as https://example.com/hook' })
    .max(500)
    .refine((value) => {
      const url = URL.parse(value);
      return !url?.username && !url?.password;
    }, 'Leave out the username and password'),
  events: z
    .array(webhookEventSchema)
    .min(1, 'Choose at least one')
    .transform((events) => WEBHOOK_EVENTS.filter((event) => events.includes(event))),
});
export type CreateWebhookInput = z.infer<typeof createWebhookSchema>;
export const updateWebhookSchema = z.object({ enabled: z.boolean() });

export const webhookSchema = z.object({
  id: z.string(),
  url: z.string(),
  events: z.array(webhookEventSchema),
  /** Switched off by the user, or by LiiV after many failures in a row. */
  enabled: z.boolean(),
  createdAt: z.string(),
});
export type WebhookInfo = z.infer<typeof webhookSchema>;
/** The only response that ever contains the signing secret. */
export const newWebhookSchema = webhookSchema.extend({ secret: z.string() });
export type NewWebhook = z.infer<typeof newWebhookSchema>;

export const deliverySchema = z.object({
  id: z.string(),
  /** One of the events, or `ping` for a test. */
  event: z.string(),
  status: z.enum(['PENDING', 'SUCCEEDED', 'FAILED']),
  attempts: z.number(),
  responseStatus: z.number().nullable(),
  error: z.string().nullable(),
  createdAt: z.string(),
});
export type DeliveryInfo = z.infer<typeof deliverySchema>;
