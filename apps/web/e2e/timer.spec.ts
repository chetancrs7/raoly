import { expect, test } from '@playwright/test';

import {
  createProject,
  expectToast,
  getAuthedApi,
  listTimeEntries,
  stopTimerIfRunning,
  waitForAppReady,
} from './helpers';

test.describe('Timer', () => {
  test('start and stop on the dashboard logs a timer entry', async ({ page }) => {
    const api = await getAuthedApi();
    await stopTimerIfRunning(api);
    const project = await createProject(api);

    await page.goto('/');
    await waitForAppReady(page);

    const card = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: 'Timer' }) });
    await card.getByRole('button', { name: 'Start timer' }).click();
    const dialog = page.getByRole('dialog', { name: 'Start timer' });
    await dialog.getByLabel('Project').selectOption(project.id);
    await dialog.getByRole('button', { name: 'Start timer' }).click();
    await expect(dialog).toBeHidden();

    // Running: the live clock and a Stop button.
    await expect(card.getByLabel('Elapsed time')).toHaveText(/\d+:\d{2}/);
    await page.waitForTimeout(2000);
    await card.getByRole('button', { name: 'Stop timer' }).click();
    await expectToast(page, /timer stopped/i);

    const entries = await listTimeEntries(api, { projectId: project.id });
    expect(entries.items).toHaveLength(1);
    expect(entries.items.at(0)?.source).toBe('timer');
    // Even a few seconds is logged as a minute.
    expect(entries.items.at(0)?.durationMinutes).toBeGreaterThanOrEqual(1);
    await api.dispose();
  });
});
