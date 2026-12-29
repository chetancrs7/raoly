import {
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  request,
} from '@playwright/test';
import type { Project, Task } from '@pm/shared';

import { API_URL, AUTH_STATE_PATH, TEST_EMAIL } from './paths';

/**
 * A unique tag for test data: "e2e-<time>-<random>". Every run, and every
 * test in it, gets its own names, so nothing depends on what's already in
 * the database.
 */
export function uniqueSuffix(): string {
  return `e2e-${String(Date.now())}-${Math.random().toString(36).slice(2, 8)}`;
}

/** The API as the test user (the same cookie the browser has). */
export function getAuthedApi(): Promise<APIRequestContext> {
  return request.newContext({ baseURL: API_URL, storageState: AUTH_STATE_PATH });
}

async function json<T>(res: Awaited<ReturnType<APIRequestContext['get']>>, what: string) {
  if (!res.ok()) throw new Error(`${what}: HTTP ${String(res.status())} ${await res.text()}`);
  return (await res.json()) as T;
}

// ── Arrange through the API, act through the UI ────────────────────────────

export async function createProject(
  api: APIRequestContext,
  overrides: { name?: string; description?: string } = {},
): Promise<Project> {
  const res = await api.post('/projects', {
    data: {
      name: overrides.name ?? `Project ${uniqueSuffix()}`,
      description: overrides.description ?? 'E2E test project',
    },
  });
  return json<Project>(res, 'createProject');
}

export async function createTask(
  api: APIRequestContext,
  projectId: string,
  overrides: { title?: string; status?: Task['status']; dueAt?: string } = {},
): Promise<Task> {
  const res = await api.post('/tasks', {
    data: {
      projectId,
      title: overrides.title ?? `Task ${uniqueSuffix()}`,
      status: overrides.status ?? 'todo',
      ...(overrides.dueAt ? { dueAt: overrides.dueAt } : {}),
    },
  });
  return json<Task>(res, 'createTask');
}

export async function getTask(api: APIRequestContext, id: string): Promise<Task> {
  return json<Task>(await api.get(`/tasks/${id}`), 'getTask');
}

export async function listTimeEntries(
  api: APIRequestContext,
  params: Record<string, string>,
): Promise<{
  items: {
    durationMinutes: number;
    source: string;
    description: string | null;
    taskId: string | null;
  }[];
}> {
  return json(await api.get('/time-entries', { params }), 'listTimeEntries');
}

/** Stops the user's timer if one runs, so each test starts from none. */
export async function stopTimerIfRunning(api: APIRequestContext): Promise<void> {
  const status = await json<{ running: boolean }>(await api.get('/timers/current'), 'getTimer');
  if (status.running) await api.post('/timers/stop', { data: {} });
}

// ── Page helpers ────────────────────────────────────────────────────────────

/** The signed-in shell has rendered: the rail and the page's heading. */
export async function waitForAppReady(page: Page): Promise<void> {
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  await expect(page.locator('main h1').first()).toBeVisible();
}

/** A Sonner toast containing `text` is on screen. */
export async function expectToast(page: Page, text: string | RegExp): Promise<void> {
  await expect(page.locator('[data-sonner-toast]').filter({ hasText: text }).first()).toBeVisible();
}

/** The list row for a task, by its title. */
export function taskRow(page: Page, title: string) {
  return page.locator('li[data-task-id]').filter({ has: page.getByRole('link', { name: title }) });
}

/**
 * A browser context with a session of its own for the test user, for tests
 * that end their session (sign out), or for the user with `email`.
 */
export async function signInFresh(browser: Browser, email = TEST_EMAIL): Promise<BrowserContext> {
  const api = await request.newContext({ baseURL: API_URL });
  const res = await api.post('/test/auth/session', { data: { email } });
  const { cookie } = await json<{ cookie: { name: string; value: string } }>(res, 'signInFresh');
  await api.dispose();
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000';
  await context.addCookies([
    { name: cookie.name, value: encodeURIComponent(cookie.value), url: baseURL },
  ]);
  return context;
}
