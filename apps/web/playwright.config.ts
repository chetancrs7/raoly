import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests (e2e/). This branch adds the axe accessibility spec only;
 * the wider suite builds on this config.
 *
 * The app under test: PLAYWRIGHT_BASE_URL if set (nothing is started), else
 * localhost:3000, started here: `pnpm dev` locally, reusing one that's
 * running; in CI `pnpm start` (the Build step has already run `next build`)
 * with e2e/signed-out-api.mjs in place of the API, which CI doesn't run.
 */
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : process.env.CI
      ? [
          {
            command: 'node e2e/signed-out-api.mjs',
            url: `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'}/health`,
            reuseExistingServer: false,
          },
          {
            command: 'pnpm start',
            url: `${baseURL}/login`,
            reuseExistingServer: false,
            timeout: 180_000,
          },
        ]
      : {
          command: 'pnpm dev',
          url: `${baseURL}/login`,
          reuseExistingServer: true,
          timeout: 180_000,
        },
});
