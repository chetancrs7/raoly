import { expect, test } from '@playwright/test';

import { createProject, getAuthedApi, uniqueSuffix, waitForAppReady } from './helpers';

test.describe('Projects', () => {
  test('creating a project in the dialog adds its card', async ({ page }) => {
    const name = `New project ${uniqueSuffix()}`;
    await page.goto('/projects');
    await waitForAppReady(page);

    await page
      .getByRole('button', { name: /new project/i })
      .first()
      .click();
    const dialog = page.getByRole('dialog', { name: 'New project' });
    await dialog.getByLabel('Name').fill(name);
    await dialog.getByLabel(/description/i).fill('Created by an E2E test');
    await dialog.getByRole('button', { name: 'Create project' }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByRole('heading', { name })).toBeVisible();
  });

  test('archiving a project moves it to the Archived filter', async ({ page }) => {
    const api = await getAuthedApi();
    const project = await createProject(api);

    await page.goto('/projects');
    await waitForAppReady(page);
    await expect(page.getByRole('heading', { name: project.name })).toBeVisible();

    await page.getByRole('button', { name: `Actions for ${project.name}` }).click();
    await page.getByRole('menuitem', { name: /archive/i }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Archive' }).click();

    // Gone from the default list (everything but archived)…
    await expect(page.getByRole('heading', { name: project.name })).toBeHidden();
    // …listed under Archived, and archived on the server.
    await page.goto('/projects?status=archived');
    await expect(page.getByRole('heading', { name: project.name })).toBeVisible();
    const saved = (await (await api.get(`/projects/${project.id}`)).json()) as { status: string };
    expect(saved.status).toBe('archived');
    await api.dispose();
  });
});
