import { expect, test } from '@playwright/test';

import { signInFresh, waitForAppReady } from './helpers';

test.describe('Authentication', () => {
  test('a signed-in user sees the dashboard', async ({ page }) => {
    await page.goto('/');
    await waitForAppReady(page);
    await expect(page).not.toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      /good (morning|afternoon|evening)/i,
    );
  });

  test('signing out ends the session and goes to /login', async ({ browser }) => {
    // Its own session: signing out the shared one would sign out every
    // test after this.
    const context = await signInFresh(browser);
    const page = await context.newPage();
    await page.goto('/');
    await waitForAppReady(page);

    await page.getByRole('button', { name: 'Account and profile' }).click();
    await page.getByRole('menuitem', { name: /sign out/i }).click();
    await expect(page).toHaveURL(/\/login/);

    // The session is gone on the server too, not just the page.
    await page.goto('/tasks');
    await expect(page).toHaveURL(/\/login/);
    await context.close();
  });

  test('a signed-out visitor is sent to /login', async ({ browser }) => {
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();
    await page.goto('/tasks');
    await expect(page).toHaveURL(/\/login/);
    await context.close();
  });
});
