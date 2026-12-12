import { defineConfig, devices } from '@playwright/test';

import { AUTH_STATE_PATH } from './e2e/paths';

/**
 * End-to-end tests (e2e/), Chromium only.
 *
 * Every test runs as one test user that global setup signs in through the
 * API's test-only endpoint (ENABLE_TEST_AUTH=true) and global teardown
 * deletes. Tests create what they need through the API, act in the UI and
 * check the result through the API; nothing depends on seeded data.
 *
 * Serial (workers: 1): the tests share that user, and some of its state is
 * global (the running timer, the offline queue).
 *
 * What it tests: PLAYWRIGHT_BASE_URL if set, else localhost:3000. Locally the
 * API and web dev servers are expected to be running (pnpm dev). In CI
 * Playwright starts both from the build (`pnpm start`), and stops them after.
 */
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000';
const apiURL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL,
    storageState: AUTH_STATE_PATH,
    trace: 'on-first-retry',
    video: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Steadier timing: Motion skips transitions under reduced motion.
    reducedMotion: 'reduce',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: process.env.CI
    ? [
        {
          command: 'pnpm --filter @pm/api start',
          url: `${apiURL}/health`,
          reuseExistingServer: false,
          timeout: 120_000,
        },
        {
          command: 'pnpm start',
          url: `${baseURL}/login`,
          reuseExistingServer: false,
          timeout: 120_000,
        },
      ]
    : undefined,
});
