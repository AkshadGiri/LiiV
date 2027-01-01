import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

/** Treats `NAME=` in an env file as unset. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional());

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  WEB_ORIGIN: z
    .url({ protocol: /^https?$/ })
    .refine((value) => URL.canParse(value) && new URL(value).origin === value, {
      message: 'must be an origin without a path or trailing slash',
    }),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  SMTP_URL: optional(z.url({ protocol: /^smtps?$/ })),
  MAIL_FROM: z.string().min(3).default('LiiV <no-reply@liiv.localhost>'),
  GOOGLE_CLIENT_ID: optional(z.string()),
  GOOGLE_CLIENT_SECRET: optional(z.string()),
  GITHUB_CLIENT_ID: optional(z.string()),
  GITHUB_CLIENT_SECRET: optional(z.string()),
  GITLAB_CLIENT_ID: optional(z.string()),
  GITLAB_CLIENT_SECRET: optional(z.string()),
  /** Encrypts stored provider tokens. Integrations are unavailable without it. */
  ENCRYPTION_KEY: optional(
    z.string().refine((value) => Buffer.from(value, 'base64').length === 32, {
      message: 'must be 32 random bytes in base64',
    }),
  ),
  /** A model on your own computer or network. Insights work without one. */
  OLLAMA_URL: optional(z.url({ protocol: /^https?$/ })),
  OLLAMA_MODEL: optional(
    z.string().refine((value) => !/[:-]cloud$/i.test(value), {
      message: 'must be a local model, because cloud models send your data to another company',
    }),
  ),
  /** Lets webhooks reach http and private addresses. Only for a LiiV that nobody else can use. */
  WEBHOOKS_ALLOW_LOCAL: z.stringbool().default(false),
  /** Set to false to run background jobs in a separate process. */
  RUN_WORKERS: z.stringbool().default(true),
  QUEUE_PREFIX: z.string().min(1).default('liiv'),
});

export type Env = z.infer<typeof envSchema>;

/** Validates configuration. Error text names variables but never echoes their values. */
export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;
  const problems = result.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`);
  throw new Error(`Invalid environment configuration:\n${problems.join('\n')}`);
}

/** Loads the repository-level .env when present. Real environment variables win. */
export function loadEnv(): Env {
  const file = resolve(__dirname, '../../../../.env');
  if (existsSync(file)) loadDotenv({ path: file, quiet: true });
  return parseEnv(process.env);
}
