import { expect, test } from '@playwright/test';

import {
  createProject,
  createTask,
  getAuthedApi,
  listTimeEntries,
  stopTimerIfRunning,
  taskRow,
  uniqueSuffix,
  waitForAppReady,
} from './helpers';

test.describe('Focus mode', () => {
  test('focus on a task, stop early, and the note becomes the entry', async ({ page }) => {
    const api = await getAuthedApi();
    await stopTimerIfRunning(api);
    const project = await createProject(api);
    const task = await createTask(api, project.id, { title: `Focus target ${uniqueSuffix()}` });

    await page.goto(`/tasks?projectId=${project.id}`);
    await waitForAppReady(page);

    // The row's "⋯" → Focus → /focus?taskId=…, which asks for a length.
    await taskRow(page, task.title)
      .getByRole('button', { name: /actions for/i })
      .click();
    await page.getByRole('menuitem', { name: 'Focus' }).click();
    await expect(page).toHaveURL(new RegExp(`/focus\\?taskId=${task.id}`));
    const setup = page.getByRole('dialog', { name: 'Focus on this task' });
    await setup.getByRole('button', { name: /^Start \d+-minute focus$/ }).click();
    await expect(setup).toBeHidden();

    // Running, on this task.
    await expect(page.getByRole('main')).toContainText(task.title);
    await expect(page.getByLabel('Focus time left')).toBeVisible();

    // Stop early: the session is logged, then the note is asked for.
    await page.getByRole('button', { name: 'Stop early' }).click();
    const note = page.getByRole('dialog', { name: /session done/i });
    await note.getByLabel(/what did you do/i).fill('E2E focus session');
    await note.getByRole('button', { name: 'Save note' }).click();
    await expect(note).toBeHidden();

    await expect
      .poll(
        async () =>
          (await listTimeEntries(api, { projectId: project.id })).items.at(0)?.description,
      )
      .toBe('E2E focus session');
    const entry = (await listTimeEntries(api, { projectId: project.id })).items.at(0);
    expect(entry?.source).toBe('pomodoro');
    expect(entry?.taskId).toBe(task.id);
    await api.dispose();
  });
});
