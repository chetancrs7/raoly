import { expect, test } from '@playwright/test';

import {
  createProject,
  createTask,
  expectToast,
  getAuthedApi,
  getTask,
  taskRow,
  waitForAppReady,
} from './helpers';

test.describe('Offline queue', () => {
  test('a task completed offline syncs when the connection is back', async ({ page, context }) => {
    const api = await getAuthedApi();
    const project = await createProject(api);
    const task = await createTask(api, project.id);

    await page.goto(`/tasks?projectId=${project.id}`);
    await waitForAppReady(page);
    const row = taskRow(page, task.title);
    await expect(row).toBeVisible();

    await context.setOffline(true);
    const banner = page.locator('main [role="status"]').filter({ hasText: /offline/i });
    await expect(banner).toBeVisible();

    // Completed offline: queued, and the server hasn't heard of it.
    await row.getByRole('checkbox', { name: `Mark “${task.title}” complete` }).click();
    await expectToast(page, /syncs when you’re back/);
    expect((await getTask(api, task.id)).status).toBe('todo');

    // Back online: the queue sends it.
    await context.setOffline(false);
    await expectToast(page, /synced 1 offline action/i);
    await expect.poll(async () => (await getTask(api, task.id)).status).toBe('done');
    await api.dispose();
  });
});
