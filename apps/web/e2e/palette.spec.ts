import { expect, test } from '@playwright/test';

import { createProject, createTask, getAuthedApi, uniqueSuffix, waitForAppReady } from './helpers';

test.describe('Command palette', () => {
  test('⌘K / Ctrl+K opens it and Enter goes to a page', async ({ page }) => {
    await page.goto('/');
    await waitForAppReady(page);

    await page.keyboard.press('ControlOrMeta+K');
    const input = page.getByPlaceholder('Type a command, project or task…');
    await expect(input).toBeFocused();
    await input.fill('time tracking');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/time$/);
    await expect(input).toBeHidden();
  });

  test('it finds a task by its title and opens it', async ({ page }) => {
    const api = await getAuthedApi();
    const project = await createProject(api);
    const tag = uniqueSuffix();
    const task = await createTask(api, project.id, { title: `Palette search ${tag}` });

    await page.goto('/');
    await waitForAppReady(page);
    await page.keyboard.press('ControlOrMeta+K');
    await page.getByPlaceholder('Type a command, project or task…').fill(tag);

    const option = page.getByRole('option').filter({ hasText: task.title });
    await expect(option).toBeVisible();
    await option.click();
    await expect(page).toHaveURL(new RegExp(`/tasks/${task.id}$`));
    await expect(page.getByRole('heading', { level: 1, name: task.title })).toBeVisible();
    await api.dispose();
  });
});
