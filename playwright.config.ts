import { defineConfig } from '@playwright/test';

/** Uses the installed Chrome, and expects the app from `npm run dev` or a production start. */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  // The first requests after a start are slower, because connections and caches are cold.
  expect: { timeout: 10_000 },
  // More browsers at once make the app under test slower than the limits above.
  workers: 3,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    channel: 'chrome',
    trace: 'retain-on-failure',
  },
});
