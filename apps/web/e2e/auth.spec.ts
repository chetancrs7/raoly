import { expect, type Page, test } from '@playwright/test';

import { signInFresh, waitForAppReady } from './helpers';

test.describe('Authentication', () => {
  test('a signed-in user sees the dashboard', async ({ page }) => {
    await page.goto('/');
    await waitForAppReady(page);
    await expect(page).not.toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      /good (morning|afternoon|evening|night)/i,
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

    // Signing out also refreshes /login; leaving before it has rendered would clash with that.
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();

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
    await expect(page.getByRole('button', { name: 'Sign up with Google' })).toBeVisible();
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

  /** /login/code with a code on its way, and Firebase answering every try with `error`. */
  async function openCodePage(page: Page, error: string) {
    // No SMS and no real project involved.
    await page.route('**/identitytoolkit.googleapis.com/**', (route) =>
      route.fulfill({
        status: 400,
        headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
        json: { error: { code: 400, message: error } },
      }),
    );
    await page.goto('/login');
    await page.evaluate(() => {
      sessionStorage.setItem(
        'raoly:phone-code',
        JSON.stringify({
          phone: '+23051234567',
          typed: '+230 5123 4567',
          verificationId: 'test',
          sentAt: Date.now(),
        }),
      );
    });
    await page.goto('/login/code');
    await expect(page.getByText('We sent 6 digits to +230 5123 4567.')).toBeVisible();
  }

  test('a wrong code is reported and can be typed again', async ({ page }) => {
    await openCodePage(page, 'INVALID_CODE');
    await page.getByLabel('6-digit code').fill('123456');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'doesn’t match' })).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByLabel('6-digit code')).toHaveValue('');
    await expect(page.getByLabel('6-digit code')).toBeFocused();
  });

  test('too many tries pause phone sign-in and leave Google', async ({ page }) => {
    await openCodePage(page, 'TOO_MANY_ATTEMPTS_TRY_LATER');
    await page.getByLabel('6-digit code').fill('123456');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Phone sign-in is paused' })).toBeFocused();
    await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  });

  test('without the phone, Google is offered and the code is one step back', async ({ page }) => {
    await openCodePage(page, 'INVALID_CODE');
    await page.getByRole('button', { name: 'I can’t get codes on this phone' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Can’t get to your phone?');
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.getByLabel('6-digit code')).toBeVisible();
  });

  test('the setup steps need an account', async ({ page }) => {
    await page.goto('/welcome/project');
    await expect(page).toHaveURL(/\/login$/);
  });
});
