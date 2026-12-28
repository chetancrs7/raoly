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

test.describe('Sign in and register', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('a first visit lands on sign in, with register one click away', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome back');

    await page.getByRole('link', { name: 'Register' }).click();
    await expect(page).toHaveURL(/\/register$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Create your account');
    await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  });

  test('an incomplete phone number is refused before anything is sent', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Phone number').fill('51234567');
    await page.getByRole('button', { name: 'Send me a code' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'country code' })).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('the code page needs a code on its way', async ({ page }) => {
    await page.goto('/login/code');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('a wrong code is reported and can be typed again', async ({ page }) => {
    // Firebase's answer to a wrong code; no SMS and no real project involved.
    await page.route('**/identitytoolkit.googleapis.com/**', (route) =>
      route.fulfill({
        status: 400,
        headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
        json: { error: { code: 400, message: 'INVALID_CODE' } },
      }),
    );
    await page.goto('/login');
    await page.evaluate(() => {
      sessionStorage.setItem(
        'raoly:phone-code',
        JSON.stringify({ phone: '+23051234567', verificationId: 'test', sentAt: Date.now() }),
      );
    });
    await page.goto('/login/code');
    await expect(page.getByText('+230 •••• ••67')).toBeVisible();
    await page.getByLabel('6-digit code').fill('123456');
    await page.getByRole('button', { name: 'Verify' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'isn’t right' })).toBeVisible();
    await expect(page.getByLabel('6-digit code')).toHaveValue('');
  });
});
