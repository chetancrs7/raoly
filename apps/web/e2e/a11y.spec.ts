import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/**
 * axe-core on each page: fails on critical or serious WCAG 2.0/2.1/2.2 A
 * and AA violations; moderate and minor ones are printed, not failed.
 *
 * The signed-out pages and the skip-link checks run without a session; the
 * signed-in pages use the test user from global setup.
 */
const PUBLIC_PAGES = [
  { name: 'login', path: '/login' },
  { name: 'two-step code', path: '/login/two-step' },
  { name: 'register', path: '/register' },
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
  { name: 'two-step sign-in', path: '/settings/two-step' },
  { name: 'system status', path: '/settings/status' },
  { name: 'focus', path: '/focus' },
  { name: 'setup: name', path: '/welcome' },
  { name: 'setup: tools', path: '/welcome/tools' },
  { name: 'setup: project', path: '/welcome/project' },
  { name: 'setup: done', path: '/welcome/done' },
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

const SIGNED_OUT = { cookies: [], origins: [] };

test.describe('signed out', () => {
  test.use({ storageState: SIGNED_OUT });

  for (const { name, path } of PUBLIC_PAGES) {
    test(`a11y: ${name} has no critical or serious violations`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await expectNoSeriousViolations(page, path);
    });
  }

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
});

test.describe('signed in', () => {
  for (const { name, path } of SIGNED_IN_PAGES) {
    test(`a11y: ${name} has no critical or serious violations`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await expectNoSeriousViolations(page, path);
    });
  }
});
