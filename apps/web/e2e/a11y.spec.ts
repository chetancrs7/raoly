import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/**
 * axe-core on each page: fails on critical or serious WCAG 2.0/2.1/2.2 A
 * and AA violations; moderate and minor ones are printed, not failed.
 *
 * Signed-out pages always run. Signed-in pages need a session, so they're
 * skipped until the E2E branch adds auth fixtures and sets
 * AUTH_TEST_AVAILABLE (they redirect to /login without one). Until then,
 * to run them by hand, set it with E2E_SESSION_COOKIE, a
 * "better-auth.session_token=…" pair for a seeded user.
 */
const PUBLIC_PAGES = [
  { name: 'login', path: '/login' },
  { name: 'offline', path: '/offline' },
];

const SIGNED_IN_PAGES = [
  { name: 'dashboard', path: '/' },
  { name: 'tasks', path: '/tasks' },
  { name: 'projects', path: '/projects' },
  { name: 'time', path: '/time' },
  { name: 'calendar', path: '/calendar' },
  { name: 'settings', path: '/settings' },
  { name: 'audit log', path: '/settings/audit' },
  { name: 'integrations', path: '/settings/integrations' },
  { name: 'focus', path: '/focus' },
];

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectNoSeriousViolations(page: Page, path: string) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const blocking = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  const rest = results.violations.filter((v) => !blocking.includes(v));
  const summary = (vs: typeof results.violations) =>
    vs.map((v) => ({
      id: v.id,
      impact: v.impact,
      description: v.description,
      nodes: v.nodes.slice(0, 3).map((n) => n.target),
    }));
  if (rest.length > 0) console.warn(`Moderate/minor on ${path}:`, summary(rest));
  if (blocking.length > 0) console.error(`Violations on ${path}:`, summary(blocking));
  expect(blocking).toHaveLength(0);
}

for (const { name, path } of PUBLIC_PAGES) {
  test(`a11y: ${name} has no critical or serious violations`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await expectNoSeriousViolations(page, path);
  });
}

test.describe('signed in', () => {
  test.skip(!process.env.AUTH_TEST_AVAILABLE, 'needs the auth fixtures from the E2E branch');

  test.beforeEach(async ({ context, baseURL }) => {
    const cookie = process.env.E2E_SESSION_COOKIE;
    if (!cookie || !baseURL) return;
    const [name = '', value = ''] = cookie.split(/=(.*)/s);
    await context.addCookies([{ name, value, url: baseURL }]);
  });

  for (const { name, path } of SIGNED_IN_PAGES) {
    test(`a11y: ${name} has no critical or serious violations`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await expectNoSeriousViolations(page, path);
    });
  }
});

test('a11y: the skip link is the first thing Tab reaches', async ({ page }) => {
  await page.goto('/login');
  await page.keyboard.press('Tab');
  await expect(page.locator(':focus')).toHaveText('Skip to main content');
  await expect(page.locator(':focus')).toBeInViewport();
});

test('a11y: the skip link moves focus to the main content', async ({ page }) => {
  await page.goto('/login');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.locator(':focus')).toHaveId('main-content');
});
