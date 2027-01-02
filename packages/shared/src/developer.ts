import { z } from 'zod';
import {
  ACTIVITY_CATEGORIES,
  type ActivityCategory,
  activityCategorySchema,
  bookStatusSchema,
  recordListFields,
} from './activity';
import { checkRange, granularitySchema } from './analytics';

// ─── API keys ────────────────────────────────────────────────────────────────

export const API_SCOPES = [
  'profile:read',
  'coding:read',
  'fitness:read',
  'sleep:read',
  'reading:read',
  'productivity:read',
] as const;
export const apiScopeSchema = z.enum(API_SCOPES);
export type ApiScope = z.infer<typeof apiScopeSchema>;

export const SCOPE_LABELS: Record<ApiScope, string> = {
  'profile:read': 'Profile',
  'coding:read': 'Coding',
  'fitness:read': 'Fitness',
  'sleep:read': 'Sleep',
  'reading:read': 'Reading',
  'productivity:read': 'Productivity',
};

export const SCOPE_BY_CATEGORY: Record<ActivityCategory, ApiScope> = {
  CODING: 'coding:read',
  FITNESS: 'fitness:read',
  SLEEP: 'sleep:read',
  READING: 'reading:read',
  PRODUCTIVITY: 'productivity:read',
};

export const readableCategories = (scopes: readonly ApiScope[]): ActivityCategory[] =>
  ACTIVITY_CATEGORIES.filter((category) => scopes.includes(SCOPE_BY_CATEGORY[category]));

export const MAX_API_KEYS = 20;
/** Requests per minute for each key. */
export const API_RATE_LIMIT = 120;
/** How long individual API requests are kept. */
export const REQUEST_LOG_DAYS = 30;
export const KEY_LIFETIMES = [30, 90, 365] as const;

export const createApiKeySchema = z.object({
  name: z.string().trim().min(1, 'Required').max(60),
  scopes: z
    .array(apiScopeSchema)
    .min(1, 'Choose at least one')
    .transform((scopes) => API_SCOPES.filter((scope) => scopes.includes(scope))),
  /** Null for a key that does not expire. */
  expiresInDays: z.literal(KEY_LIFETIMES).nullable(),
});
export type CreateApiKeyInput = z.infer<typeof createApiKeySchema>;

export const apiKeySchema = z.object({
  id: z.string(),
  name: z.string(),
  /** The first characters of the secret, to recognize it by. */
  preview: z.string(),
  scopes: z.array(apiScopeSchema),
  createdAt: z.string(),
  lastUsedAt: z.string().nullable(),
  expiresAt: z.string().nullable(),
  /** Within the last 30 days. */
  requestCount: z.number(),
});
export type ApiKeyInfo = z.infer<typeof apiKeySchema>;

/** The only response that ever contains the secret. */
export const newApiKeySchema = apiKeySchema.extend({ secret: z.string() });
export type NewApiKey = z.infer<typeof newApiKeySchema>;

export const apiUsageSchema = z.object({
  /** One entry per day for the last 30 days, in the account's timezone. */
  daily: z.array(z.object({ date: z.string(), requests: z.number(), errors: z.number() })),
  recent: z.array(
    z.object({
      id: z.string(),
      keyName: z.string(),
      path: z.string(),
      status: z.number(),
      durationMs: z.number(),
      requestId: z.string(),
      createdAt: z.string(),
    }),
  ),
});
export type ApiUsage = z.infer<typeof apiUsageSchema>;

// ─── Public API v1 ───────────────────────────────────────────────────────────

export const publicProfileSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  timezone: z.string(),
  createdAt: z.string(),
});
export type PublicProfile = z.infer<typeof publicProfileSchema>;

const optionalRange = z.object({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});
const checkOptionalRange = (
  { from, to }: z.infer<typeof optionalRange>,
  ctx: z.RefinementCtx,
): void => {
  if (from && to) checkRange({ from, to }, ctx);
  else if (from ?? to) {
    const path = [from ? 'to' : 'from'];
    ctx.addIssue({ code: 'custom', path, message: 'send both "from" and "to", or neither' });
  }
};
export const publicRangeSchema = optionalRange.superRefine(checkOptionalRange);
export type PublicRangeQuery = z.infer<typeof publicRangeSchema>;
export const publicSummarySchema = optionalRange
  .extend({ granularity: granularitySchema.default('day') })
  .superRefine(checkOptionalRange);
export type PublicSummaryQuery = z.infer<typeof publicSummarySchema>;

export const recordListSchema = z
  .object(recordListFields)
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    message: 'must not be after "to"',
    path: ['from'],
  });
export type RecordListQuery = z.infer<typeof recordListSchema>;

export const publicBooksSchema = z.object({
  status: bookStatusSchema.optional(),
});
export type PublicBooksQuery = z.infer<typeof publicBooksSchema>;

export const periodSchema = z.object({
  /** The day, or the Monday that starts the week. */
  start: z.string(),
  total: z.number(),
  /** Only categories that the key may read. */
  categories: z.partialRecord(
    activityCategorySchema,
    z.object({ count: z.number(), minutes: z.number() }),
  ),
});
export type Period = z.infer<typeof periodSchema>;

export type EndpointParam = 'range' | 'granularity' | 'paging' | 'filters' | 'id' | 'bookStatus';
export interface PublicEndpoint {
  /** Below `/api/v1`. */
  path: string;
  summary: string;
  /** `any-category` needs at least one category and returns only those the key may read. */
  scope: ApiScope | 'any-category';
  params: EndpointParam[];
}

/** Drives the developer portal. A test compares it with the generated OpenAPI document. */
export const PUBLIC_ENDPOINTS: PublicEndpoint[] = [
  { path: '/profile', summary: 'Your profile', scope: 'profile:read', params: [] },
  {
    path: '/activities',
    summary: 'Search and page through all records',
    scope: 'any-category',
    params: ['range', 'paging', 'filters'],
  },
  {
    path: '/activities/daily',
    summary: 'Totals per day',
    scope: 'any-category',
    params: ['range'],
  },
  {
    path: '/activities/weekly',
    summary: 'Totals per week',
    scope: 'any-category',
    params: ['range'],
  },
  { path: '/activities/{id}', summary: 'One record', scope: 'any-category', params: ['id'] },
  {
    path: '/coding/summary',
    summary: 'Coding statistics and trend',
    scope: 'coding:read',
    params: ['range', 'granularity'],
  },
  {
    path: '/coding/commits',
    summary: 'Commits',
    scope: 'coding:read',
    params: ['range', 'paging'],
  },
  {
    path: '/fitness/summary',
    summary: 'Fitness statistics and trend',
    scope: 'fitness:read',
    params: ['range', 'granularity'],
  },
  {
    path: '/fitness/workouts',
    summary: 'Workouts',
    scope: 'fitness:read',
    params: ['range', 'paging'],
  },
  {
    path: '/sleep/summary',
    summary: 'Sleep statistics and trend',
    scope: 'sleep:read',
    params: ['range', 'granularity'],
  },
  {
    path: '/sleep/history',
    summary: 'Nights',
    scope: 'sleep:read',
    params: ['range', 'paging'],
  },
  {
    path: '/reading/summary',
    summary: 'Reading statistics and trend',
    scope: 'reading:read',
    params: ['range', 'granularity'],
  },
  {
    path: '/reading/sessions',
    summary: 'Reading sessions',
    scope: 'reading:read',
    params: ['range', 'paging'],
  },
  {
    path: '/reading/books',
    summary: 'Books with reading progress',
    scope: 'reading:read',
    params: ['bookStatus'],
  },
  {
    path: '/productivity/summary',
    summary: 'Productivity statistics and trend',
    scope: 'productivity:read',
    params: ['range', 'granularity'],
  },
  {
    path: '/insights',
    summary: 'Changes, patterns and links in your records',
    scope: 'any-category',
    params: ['range'],
  },
];
