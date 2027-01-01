/** Always a dedicated test database, never the one from .env. */
const databaseUrl = new URL(
  process.env.TEST_DATABASE_URL ?? 'postgresql://liiv:liiv@127.0.0.1:5442/liiv_test',
);
// Many apps run at the same time, and PostgreSQL accepts 100 connections in total.
databaseUrl.searchParams.set('connection_limit', '5');

export const TEST_ENV = {
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  WEB_ORIGIN: 'http://localhost:3000',
  DATABASE_URL: databaseUrl.href,
  ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
  // Prisma loads .env, but never replaces what is set here. Tests must not see real credentials.
  GOOGLE_CLIENT_ID: '',
  GOOGLE_CLIENT_SECRET: '',
  GITHUB_CLIENT_ID: '',
  GITHUB_CLIENT_SECRET: '',
  GITLAB_CLIENT_ID: '',
  GITLAB_CLIENT_SECRET: '',
  SMTP_URL: '',
  OLLAMA_URL: '',
  OLLAMA_MODEL: '',
  WEBHOOKS_ALLOW_LOCAL: 'false',
  // Only tests that need background jobs run them.
  RUN_WORKERS: 'false',
  REDIS_URL: process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:6389/1',
};
