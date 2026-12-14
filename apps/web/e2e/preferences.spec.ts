import { type APIRequestContext, expect, request, test } from '@playwright/test';

import { expectToast, getAuthedApi, uniqueSuffix, waitForAppReady } from './helpers';
import { API_URL } from './paths';

const DEFAULTS = {
  timezone: null,
  digestEnabled: true,
  digestDay: 7,
  digestHour: 18,
  taskRemindersEnabled: true,
  idleDetectionEnabled: true,
  idleDetectionThresholdMinutes: 15,
};

/** A second, brand-new account (no preferences row), and its cookie header. */
async function freshUser() {
  const anon = await request.newContext({ baseURL: API_URL });
  const res = await anon.post('/test/auth/session', {
    data: { email: `prefs-${uniqueSuffix()}@raoly.test` },
  });
  const user = (await res.json()) as { userId: string; cookie: { name: string; value: string } };
  const headers = { cookie: `${user.cookie.name}=${encodeURIComponent(user.cookie.value)}` };
  return {
    anon,
    userId: user.userId,
    headers,
    async dispose() {
      await anon.post('/test/auth/cleanup', { data: { userId: user.userId } });
      await anon.dispose();
    },
  };
}

test.describe('Preferences', () => {
  let api: APIRequestContext;

  test.beforeAll(async () => {
    api = await getAuthedApi();
  });

  // The test user is shared with the other specs: put every default back.
  test.afterEach(async () => {
    await api.patch('/preferences', { data: DEFAULTS });
  });

  test.afterAll(async () => {
    await api.dispose();
  });

  test('a user who never saved any gets the defaults, and the old schedule', async () => {
    const user = await freshUser();
    try {
      const prefs = await user.anon.get('/preferences', { headers: user.headers });
      expect(prefs.status()).toBe(200);
      expect(await prefs.json()).toEqual({
        userId: user.userId,
        ...DEFAULTS,
        configuredAt: null,
        updatedAt: null,
      });

      // Reading doesn't create a row: still unconfigured.
      const again = (await (
        await user.anon.get('/preferences', { headers: user.headers })
      ).json()) as { configuredAt: string | null };
      expect(again.configuredAt).toBeNull();

      // The digest still goes Sundays at 18:00 (UTC until a browser reports a zone).
      const digest = (await (
        await user.anon.get('/weekly-digest/settings', { headers: user.headers })
      ).json()) as { timeZone: string; timeZonePinned: boolean; nextSendAt: string };
      expect(digest.timeZone).toBe('UTC');
      expect(digest.timeZonePinned).toBe(false);
      const next = new Date(digest.nextSendAt);
      expect(next.getUTCDay()).toBe(0);
      expect(next.getUTCHours()).toBe(18);
    } finally {
      await user.dispose();
    }
  });

  test('PATCH saves a subset, keeps the rest, and moves the digest', async () => {
    const res = await api.patch('/preferences', {
      data: { digestDay: 1, digestHour: 8, timezone: 'Asia/Tokyo' },
    });
    expect(res.status()).toBe(200);
    const prefs = (await res.json()) as typeof DEFAULTS & { configuredAt: string | null };
    expect(prefs).toMatchObject({
      ...DEFAULTS,
      digestDay: 1,
      digestHour: 8,
      timezone: 'Asia/Tokyo',
    });
    expect(prefs.configuredAt).not.toBeNull();

    const digest = (await (await api.get('/weekly-digest/settings')).json()) as {
      timeZone: string;
      timeZonePinned: boolean;
      nextSendAt: string;
    };
    expect(digest).toMatchObject({ timeZone: 'Asia/Tokyo', timeZonePinned: true });
    // Monday 08:00 in Tokyo is Sunday 23:00 UTC.
    const next = new Date(digest.nextSendAt);
    expect([next.getUTCDay(), next.getUTCHours()]).toEqual([0, 23]);

    // Off: no next send.
    await api.patch('/preferences', { data: { digestEnabled: false } });
    const off = (await (await api.get('/weekly-digest/settings')).json()) as {
      nextSendAt: string | null;
    };
    expect(off.nextSendAt).toBeNull();
  });

  test('bad values are a 400 and change nothing', async () => {
    const bad = [
      {},
      { digestDay: 0 },
      { digestDay: 8 },
      { digestHour: 24 },
      { idleDetectionThresholdMinutes: 20 },
      { timezone: 'Mars/Olympus' },
      { digestEnabled: 'yes' },
      { somethingElse: true },
    ];
    for (const data of bad) {
      const res = await api.patch('/preferences', { data });
      expect(res.status(), JSON.stringify(data)).toBe(400);
    }
    const prefs = (await (await api.get('/preferences')).json()) as Record<string, unknown>;
    expect(prefs).toMatchObject(DEFAULTS);
  });

  test('another user’s changes stay theirs', async () => {
    const user = await freshUser();
    try {
      await user.anon.patch('/preferences', {
        headers: user.headers,
        data: { digestEnabled: false, idleDetectionThresholdMinutes: 60 },
      });
      const mine = (await (await api.get('/preferences')).json()) as Record<string, unknown>;
      expect(mine).toMatchObject(DEFAULTS);
    } finally {
      await user.dispose();
    }
  });

  test('Settings saves to the account and survives a reload', async ({ page }) => {
    await page.goto('/settings');
    await waitForAppReady(page);
    const notifications = page.locator('section').filter({
      has: page.getByRole('heading', { name: 'Notifications' }),
    });

    await notifications.getByLabel('Day', { exact: true }).selectOption({ label: 'Friday' });
    await expectToast(page, 'Digest on Fridays');
    await notifications.getByLabel('Time', { exact: true }).selectOption('7');
    await expectToast(page, 'Digest at 07:00');
    await expect(notifications.getByText(/Gmail · Friday 07:00/)).toBeVisible();

    await notifications.getByRole('switch', { name: /Task overdue/ }).click();
    await expectToast(page, 'Task reminders off');

    const idle = page.locator('section').filter({
      has: page.getByRole('heading', { name: 'Idle detection' }),
    });
    await idle.getByLabel(/Consider me idle after/).selectOption('30');
    await expectToast(page, 'Idle after 30 minutes');

    await page.reload();
    await waitForAppReady(page);
    await expect(notifications.getByLabel('Day', { exact: true })).toHaveValue('5');
    await expect(notifications.getByLabel('Time', { exact: true })).toHaveValue('7');
    await expect(notifications.getByRole('switch', { name: /Task overdue/ })).not.toBeChecked();
    await expect(idle.getByLabel(/Consider me idle after/)).toHaveValue('30');

    const saved = (await (await api.get('/preferences')).json()) as Record<string, unknown>;
    expect(saved).toMatchObject({
      digestDay: 5,
      digestHour: 7,
      taskRemindersEnabled: false,
      idleDetectionThresholdMinutes: 30,
    });
  });

  test('idle settings saved on this device move to the account once', async ({ page }) => {
    await page.addInitScript(() => {
      // Only before the first load: the migration then removes it.
      if (!sessionStorage.getItem('seeded')) {
        sessionStorage.setItem('seeded', '1');
        localStorage.setItem(
          'raoly:timer-settings',
          JSON.stringify({ idleDetectionEnabled: false, idleThresholdMinutes: 10 }),
        );
      }
    });
    await page.goto('/');
    await waitForAppReady(page);

    await expect
      .poll(async () => (await (await api.get('/preferences')).json()) as Record<string, unknown>)
      .toMatchObject({ idleDetectionEnabled: false, idleDetectionThresholdMinutes: 10 });
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('raoly:timer-settings')))
      .toBeNull();

    // The account wins from now on: an old copy turning up again is dropped.
    await api.patch('/preferences', { data: { idleDetectionThresholdMinutes: 60 } });
    await page.evaluate(() => {
      localStorage.setItem(
        'raoly:timer-settings',
        JSON.stringify({ idleDetectionEnabled: true, idleThresholdMinutes: 5 }),
      );
    });
    await page.reload();
    await waitForAppReady(page);
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('raoly:timer-settings')))
      .toBeNull();
    const prefs = (await (await api.get('/preferences')).json()) as Record<string, unknown>;
    expect(prefs).toMatchObject({ idleDetectionEnabled: false, idleDetectionThresholdMinutes: 60 });
  });
});
