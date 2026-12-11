import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { type FullConfig, request } from '@playwright/test';

import { API_URL, AUTH_STATE_PATH, AUTH_USER_PATH, TEST_EMAIL } from './paths';

interface TestSession {
  userId: string;
  cookie: { name: string; value: string };
}

/**
 * Signs the test user in once for the whole run through the API's test-only
 * endpoint (Google sign-in can't be automated) and saves the cookie as
 * Playwright storage state, which every test starts from.
 */
export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]?.use.baseURL ?? 'http://localhost:3000';
  const api = await request.newContext({ baseURL: API_URL });
  try {
    const health = await api.get('/health').catch(() => null);
    if (!health?.ok()) {
      throw new Error(
        `The API isn't reachable at ${API_URL}/health. Start it before the E2E tests.`,
      );
    }

    const res = await api.post('/test/auth/session', { data: { email: TEST_EMAIL } });
    if (res.status() === 404) {
      throw new Error(
        'POST /test/auth/session answered 404: start the API with ENABLE_TEST_AUTH=true (apps/api/.env).',
      );
    }
    if (!res.ok()) {
      throw new Error(`Test sign-in failed: HTTP ${String(res.status())} ${await res.text()}`);
    }
    const session = (await res.json()) as TestSession;

    mkdirSync(dirname(AUTH_STATE_PATH), { recursive: true });
    writeFileSync(
      AUTH_STATE_PATH,
      JSON.stringify(
        {
          cookies: [
            {
              name: session.cookie.name,
              value: encodeURIComponent(session.cookie.value),
              domain: new URL(baseURL).hostname,
              path: '/',
              expires: Math.floor(Date.now() / 1000) + 24 * 60 * 60,
              httpOnly: true,
              secure: false,
              sameSite: 'Lax',
            },
          ],
          origins: [],
        },
        null,
        2,
      ),
    );
    writeFileSync(AUTH_USER_PATH, JSON.stringify({ userId: session.userId, email: TEST_EMAIL }));
    console.log(`✓ Signed in as ${TEST_EMAIL}`);
  } finally {
    await api.dispose();
  }
}
