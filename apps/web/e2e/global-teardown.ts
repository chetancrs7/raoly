import { existsSync, readFileSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';

import { request } from '@playwright/test';

import { API_URL, AUTH_STATE_PATH, AUTH_USER_PATH } from './paths';

/**
 * Deletes the test user, and with it (foreign keys cascade) every project,
 * task, entry and comment the tests created. The next run starts empty.
 */
export default async function globalTeardown() {
  if (!existsSync(AUTH_USER_PATH)) return;
  const { userId } = JSON.parse(readFileSync(AUTH_USER_PATH, 'utf8')) as { userId: string };

  const api = await request.newContext({ baseURL: API_URL });
  try {
    const res = await api.post('/test/auth/cleanup', { data: { userId } });
    if (!res.ok()) console.warn(`Test user cleanup failed: HTTP ${String(res.status())}`);
  } catch (err) {
    console.warn(`Test user cleanup failed: ${(err as Error).message}`);
  } finally {
    await api.dispose();
  }
  rmSync(dirname(AUTH_STATE_PATH), { recursive: true, force: true });
}
