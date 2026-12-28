import { createHmac } from 'node:crypto';

import { expect, type Page, request, test } from '@playwright/test';

import { expectToast, signInFresh, uniqueSuffix } from './helpers';
import { API_URL } from './paths';

/** What an authenticator app shows for `secret` now (RFC 6238). */
function totp(secret: string): string {
  let bits = '';
  for (const c of secret) {
    bits += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0');
  }
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac('sha1', key).update(counter).digest();
  const offset = (digest.at(-1) ?? 0) & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

test('two-step sign-in: on with a first code, off only with another', async ({ browser }) => {
  // A user of its own: turning it on replaces the session the other tests share.
  const email = `${uniqueSuffix()}@raoly.test`;
  const context = await signInFresh(browser, email);
  const api = await request.newContext({ baseURL: API_URL });
  const { userId } = (await (await api.post('/test/auth/session', { data: { email } })).json()) as {
    userId: string;
  };

  try {
    const page = await context.newPage();
    await page.goto('/settings/two-step');
    await page.getByRole('button', { name: 'Turn on' }).click();

    const setup = page.getByRole('dialog');
    await expect(setup.getByRole('img', { name: /QR code/ })).toBeVisible();
    const secret = (await setup.getByTestId('setup-key').innerText()).replaceAll(/\s/g, '');
    await setup.getByLabel('6-digit code').fill(totp(secret));
    await setup.getByRole('button', { name: 'Turn on' }).click();

    await expect(setup.getByRole('heading', { name: 'Save your backup codes' })).toBeVisible();
    const codes = await setup
      .getByRole('list', { name: 'Backup codes' })
      .getByRole('listitem')
      .allInnerTexts();
    expect(codes).toHaveLength(10);
    await setup.getByRole('button', { name: 'I’ve saved them' }).click();
    await expect(page.getByText('On', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Turn off' }).click();
    const off = page.getByRole('dialog');
    await off.getByLabel(/Code from the app/).fill('not-a-code');
    await off.getByRole('button', { name: 'Turn off' }).click();
    await expect(off.getByText('That backup code doesn’t work')).toBeVisible();
    await off.getByLabel(/Code from the app/).fill(codes[0] ?? '');
    await off.getByRole('button', { name: 'Turn off' }).click();
    await expectToast(page, 'Two-step sign-in is off');
    await expect(page.getByText('Off', { exact: true })).toBeVisible();
  } finally {
    await api.post('/test/auth/cleanup', { data: { userId } });
    await api.dispose();
    await context.close();
  }
});

/*
 * The page after Google or the SMS code. Neither can be automated, so the
 * API's answers are faked here; apps/api/test/two-step.test.ts checks the
 * real ones, and that no sign-in gets past them.
 */
test.describe('The code after signing in', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  async function answer(page: Page, path: string, status: number, code: string) {
    await page.route(`**/api/auth/two-factor/${path}`, (route) =>
      route.fulfill({
        status,
        headers: {
          'access-control-allow-origin': 'http://localhost:3000',
          'access-control-allow-credentials': 'true',
          'access-control-allow-headers': 'content-type',
        },
        json: { code, message: code },
      }),
    );
  }

  test('a wrong code can be typed again', async ({ page }) => {
    await answer(page, 'verify-totp', 401, 'INVALID_CODE');
    await page.goto('/login/two-step');
    await page.getByLabel('6-digit code').fill('123456');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'doesn’t match' })).toBeVisible();
    await expect(page.getByLabel('6-digit code')).toHaveValue('');
    await expect(page.getByLabel('6-digit code')).toBeFocused();
  });

  test('a backup code is sent as one', async ({ page }) => {
    await answer(page, 'verify-backup-code', 401, 'INVALID_BACKUP_CODE');
    await page.goto('/login/two-step');
    await page.getByRole('button', { name: 'Use a backup code' }).click();
    await page.getByLabel('Backup code').fill('abc12-DEF34');
    await page.getByRole('switch').click();
    const sent = page.waitForRequest('**/two-factor/verify-backup-code');
    await page.getByRole('button', { name: 'Sign in' }).click();
    expect((await sent).postDataJSON()).toEqual({ code: 'abc12-DEF34', trustDevice: true });
    await expect(page.getByRole('alert').filter({ hasText: 'used once' })).toBeVisible();
  });

  test('without a sign-in under way, it offers to start again', async ({ page }) => {
    // The real API: there is no challenge cookie.
    await page.goto('/login/two-step');
    await page.getByLabel('6-digit code').fill('123456');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Start again' })).toBeFocused();
    await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  });

  test('a locked account says how long to wait', async ({ page }) => {
    await answer(page, 'verify-totp', 429, 'ACCOUNT_TEMPORARILY_LOCKED');
    await page.goto('/login/two-step');
    await page.getByLabel('6-digit code').fill('123456');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Sign-in is paused' })).toBeFocused();
  });
});
