import { expect, type Page, test } from '@playwright/test';

import { waitForAppReady } from './helpers';

/**
 * Largest Contentful Paint on the main pages: a canary for regressions
 * (something heavy landing in first load), not a benchmark. Meaningful only
 * against a production build (`next start`), which is what CI runs. Each
 * test logs its number, so the trend shows in CI output; measured values and
 * the reasoning behind the budgets are in PERFORMANCE.md.
 */
const BUDGET_MS = { app: 2500, login: 2000 };

async function measureLcp(page: Page): Promise<number> {
  // The largest element may still be loading until requests settle.
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => undefined);
  return page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        // buffered: the entry has usually fired before this runs.
        const observer = new PerformanceObserver((list) => {
          const last = list.getEntries().at(-1);
          if (last) {
            observer.disconnect();
            resolve(last.startTime);
          }
        });
        observer.observe({ type: 'largest-contentful-paint', buffered: true });
        // No entry at all: fail clearly (-1) rather than hang to the timeout.
        setTimeout(() => {
          observer.disconnect();
          resolve(-1);
        }, 4_000);
      }),
  );
}

test.describe('Performance', () => {
  for (const path of ['/', '/tasks', '/projects']) {
    test(`${path} LCP within budget`, async ({ page }) => {
      await page.goto(path);
      await waitForAppReady(page);
      const lcp = await measureLcp(page);
      console.log(`[LCP] ${path} → ${lcp.toFixed(0)}ms`);
      expect(lcp).toBeGreaterThan(0);
      expect(lcp).toBeLessThan(BUDGET_MS.app);
    });
  }

  test.describe('signed out', () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test('/login LCP within budget', async ({ page }) => {
      await page.goto('/login');
      const lcp = await measureLcp(page);
      console.log(`[LCP] /login → ${lcp.toFixed(0)}ms`);
      expect(lcp).toBeGreaterThan(0);
      expect(lcp).toBeLessThan(BUDGET_MS.login);
    });
  });
});
