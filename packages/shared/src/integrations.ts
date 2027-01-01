import { z } from 'zod';

export const integrationIdSchema = z.enum(['github', 'google_calendar', 'gitlab']);
export type IntegrationId = z.infer<typeof integrationIdSchema>;

export const jobStatusSchema = z.enum(['QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED']);
export type JobStatus = z.infer<typeof jobStatusSchema>;
export const isJobActive = (status: JobStatus) => status === 'QUEUED' || status === 'RUNNING';

export const syncRunSchema = z.object({
  id: z.string(),
  trigger: z.enum(['CONNECT', 'MANUAL', 'SCHEDULED']),
  status: jobStatusSchema,
  created: z.number(),
  updated: z.number(),
  deleted: z.number(),
  /** Why it failed or what it is waiting for, in words that are safe to display. */
  message: z.string().nullable(),
  createdAt: z.string(),
  finishedAt: z.string().nullable(),
});
export type SyncRunInfo = z.infer<typeof syncRunSchema>;

export const integrationSchema = z.object({
  id: integrationIdSchema,
  /** False when the server has no credentials for this provider. */
  available: z.boolean(),
  connection: z
    .object({
      accountLabel: z.string(),
      status: z.enum(['ACTIVE', 'NEEDS_REAUTH']),
      includesPrivate: z.boolean(),
      connectedAt: z.string(),
      lastSyncedAt: z.string().nullable(),
      nextSyncAt: z.string().nullable(),
      latestRun: syncRunSchema.nullable(),
      /** Finished syncs in the last 30 days. */
      recent: z.object({ succeeded: z.number(), failed: z.number() }),
    })
    .nullable(),
});
export type IntegrationInfo = z.infer<typeof integrationSchema>;

/** Values of `?error=` that the API may send the browser back to /integrations with. */
export const connectErrorSchema = z.enum([
  'connect_cancelled',
  'connect_expired',
  'connect_scope',
  'connect_failed',
]);
export type ConnectError = z.infer<typeof connectErrorSchema>;

// ─── CSV import ──────────────────────────────────────────────────────────────

export const IMPORT_MAX_BYTES = 2 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 10_000;

export const importKindSchema = z.enum(['fitness', 'sleep', 'reading']);
export type ImportKind = z.infer<typeof importKindSchema>;

interface ImportFormat {
  required: string[];
  optional: string[];
  /** A valid file, offered as a template. */
  example: string;
}

export const IMPORT_FORMATS: Record<ImportKind, ImportFormat> = {
  fitness: {
    required: ['start', 'type', 'duration_minutes'],
    optional: ['distance_km', 'calories'],
    example:
      'start,type,duration_minutes,distance_km,calories\n' +
      '2026-01-05 07:30,run,32,5.4,340\n' +
      '2026-01-06 18:00,strength,45,,270\n',
  },
  sleep: {
    required: ['start', 'end'],
    optional: ['quality'],
    example:
      'start,end,quality\n2026-01-04 23:10,2026-01-05 06:50,4\n2026-01-05 23:40,2026-01-06 07:05,3\n',
  },
  reading: {
    required: ['start', 'book', 'pages'],
    optional: ['author', 'duration_minutes', 'total_pages', 'finished'],
    example:
      'start,book,author,pages,duration_minutes,total_pages,finished\n' +
      '2026-01-05 21:00,Emma,Jane Austen,24,40,474,no\n' +
      '2026-01-06 21:15,Emma,Jane Austen,18,30,474,no\n',
  },
};

export const startImportSchema = z.object({
  kind: importKindSchema,
  fileName: z.string().trim().min(1).max(200),
});

export const importSchema = z.object({
  id: z.string(),
  kind: importKindSchema,
  fileName: z.string(),
  status: jobStatusSchema,
  imported: z.number(),
  duplicates: z.number(),
  invalid: z.number(),
  /** The first problems found. `row` counts from 1 and includes the header line. */
  errors: z.array(z.object({ row: z.number(), message: z.string() })),
  message: z.string().nullable(),
  createdAt: z.string(),
});
export type ImportInfo = z.infer<typeof importSchema>;
