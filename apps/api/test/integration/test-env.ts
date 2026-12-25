/** Always a dedicated test database, never the one from .env. */
export const TEST_ENV = {
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  WEB_ORIGIN: 'http://localhost:3000',
  DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgresql://liiv:liiv@localhost:5442/liiv_test',
  REDIS_URL: process.env.TEST_REDIS_URL ?? 'redis://localhost:6389/1',
};
