import { expect, test } from '@playwright/test';
import type { Project, Task } from '@pm/shared';

import { getAuthedApi, uniqueSuffix, waitForAppReady } from './helpers';

test.describe('Setup after registering', () => {
  test('name, tools skipped, a first project with a task, then the app', async ({ page }) => {
    const project = `Relaunch ${uniqueSuffix()}`;
    const task = `Sitemap ${uniqueSuffix()}`;

    await page.goto('/welcome');
    await page.getByLabel('Full name').fill('Maya Rivera');
    await page.getByRole('button', { name: 'Continue' }).click();

    await expect(page).toHaveURL(/\/welcome\/tools$/);
    await expect(page.getByRole('button', { name: 'Connect Google' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Connect GitHub' })).toBeVisible();
    await page.getByRole('link', { name: 'Skip for now' }).click();

    await expect(page).toHaveURL(/\/welcome\/project$/);
    await page.getByRole('button', { name: 'Create project' }).click();
    await expect(page.getByText('Give the project a name')).toBeVisible();
    await page.getByLabel('Project name').fill(project);
    // The second task stays empty: only what was written is created.
    await page.getByLabel('Task 1').fill(task);
    await page.getByRole('button', { name: 'Create project' }).click();

    await expect(page).toHaveURL(/\/welcome\/done$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('You’re all set, Maya');
    await expect(page.getByRole('listitem').filter({ hasText: project })).toContainText('1 task');

    const api = await getAuthedApi();
    const projects = (await (
      await api.get('/projects', { params: { search: project } })
    ).json()) as { items: Project[] };
    expect(projects.items).toHaveLength(1);
    const tasks = (await (
      await api.get('/tasks', { params: { projectId: projects.items[0]?.id ?? '' } })
    ).json()) as { items: Task[] };
    expect(tasks.items.map((t) => t.title)).toEqual([task]);
    await api.dispose();

    await page.getByRole('link', { name: 'Open Raoly' }).click();
    await waitForAppReady(page);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Maya');
  });
});
