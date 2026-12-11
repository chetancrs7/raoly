import { expect, test } from '@playwright/test';

import {
  createProject,
  createTask,
  getAuthedApi,
  getTask,
  taskRow,
  uniqueSuffix,
  waitForAppReady,
} from './helpers';

test.describe('Tasks', () => {
  test('create, complete and reopen a task', async ({ page }) => {
    const api = await getAuthedApi();
    const project = await createProject(api);
    const title = `Task ${uniqueSuffix()}`;

    await page.goto(`/tasks?projectId=${project.id}`);
    await waitForAppReady(page);

    // Create in the dialog.
    await page
      .getByRole('button', { name: /new task/i })
      .first()
      .click();
    const dialog = page.getByRole('dialog', { name: 'New task' });
    await dialog.getByLabel('Project').selectOption(project.id);
    await dialog.getByLabel('Title').fill(title);
    await dialog.getByRole('button', { name: 'Create task' }).click();
    await expect(dialog).toBeHidden();
    const row = taskRow(page, title);
    await expect(row).toBeVisible();
    const id = await row.getAttribute('data-task-id');
    if (!id) throw new Error('The new row has no data-task-id');
    expect((await getTask(api, id)).status).toBe('todo');

    // Complete from the row's checkbox: it leaves the open list…
    await row.getByRole('checkbox', { name: `Mark “${title}” complete` }).click();
    await expect.poll(async () => (await getTask(api, id)).status).toBe('done');
    await expect(row).toBeHidden();

    // …and is under Completed, where it can be reopened.
    await page.getByRole('radio', { name: 'Completed' }).click();
    const reopen = taskRow(page, title).getByRole('checkbox', {
      name: `Mark “${title}” not complete`,
    });
    await expect(reopen).toBeChecked();
    await reopen.click();
    await expect.poll(async () => (await getTask(api, id)).status).toBe('todo');
    await api.dispose();
  });

  test('the list shows open tasks; Completed shows done ones', async ({ page }) => {
    const api = await getAuthedApi();
    const project = await createProject(api);
    const open = await createTask(api, project.id, { title: `Open ${uniqueSuffix()}` });
    const done = await createTask(api, project.id, {
      title: `Done ${uniqueSuffix()}`,
      status: 'done',
    });

    await page.goto(`/tasks?projectId=${project.id}`);
    await waitForAppReady(page);
    await expect(taskRow(page, open.title)).toBeVisible();
    await expect(taskRow(page, done.title)).toBeHidden();

    await page.getByRole('radio', { name: 'Completed' }).click();
    await expect(page).toHaveURL(/when=completed/);
    await expect(taskRow(page, done.title)).toBeVisible();
    await expect(taskRow(page, open.title)).toBeHidden();
    await api.dispose();
  });
});
