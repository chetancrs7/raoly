import { expect, test } from '@playwright/test';

import { waitForAppReady } from './helpers';

test.describe('Keyboard shortcuts', () => {
  test('G then T goes to Tasks', async ({ page }) => {
    await page.goto('/');
    await waitForAppReady(page);
    await page.keyboard.press('g');
    await page.keyboard.press('t');
    await expect(page).toHaveURL(/\/tasks$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Tasks' })).toBeVisible();
  });

  test('N opens the new task dialog', async ({ page }) => {
    await page.goto('/tasks');
    await waitForAppReady(page);
    await page.keyboard.press('n');
    await expect(page.getByRole('dialog', { name: 'New task' })).toBeVisible();
    await expect(page.getByLabel('Title')).toBeFocused();
  });

  test('? opens the shortcut list', async ({ page }) => {
    await page.goto('/');
    await waitForAppReady(page);
    await page.keyboard.press('Shift+Slash');
    await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
  });

  test('typing in a field never triggers shortcuts', async ({ page }) => {
    await page.goto('/tasks');
    await waitForAppReady(page);
    const search = page.getByPlaceholder('Search tasks');
    await search.click();
    // Real key presses (fill() would skip the keyboard handler entirely).
    await search.pressSequentially('ngt?');
    await expect(search).toHaveValue('ngt?');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page).toHaveURL(/\/tasks/);
  });
});
