import { expect, request, test } from '@playwright/test';

import { createProject, createTask, getAuthedApi, uniqueSuffix, waitForAppReady } from './helpers';
import { API_URL } from './paths';
import { readZip } from './zip';

interface Manifest {
  schemaVersion: string;
  counts: Record<string, number>;
  includes: { embeddings: boolean; audit: boolean };
  truncated: string[];
}

/** The ZIP's files by name without the pm-export-YYYY-MM-DD/ folder. */
function unpack(body: Buffer) {
  const files = new Map<string, Buffer>();
  for (const [name, data] of readZip(body)) {
    expect(name).toMatch(/^pm-export-\d{4}-\d{2}-\d{2}\//);
    files.set(name.replace(/^[^/]+\//, ''), data);
  }
  const json = (name: string): unknown => {
    const data = files.get(name);
    if (!data) throw new Error(`${name} missing from the export`);
    return JSON.parse(data.toString('utf8'));
  };
  return { files, json };
}

/** Every object key anywhere in a JSON value. */
function keysOf(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) for (const v of value) keysOf(v, out);
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      out.add(k);
      keysOf(v, out);
    }
  }
  return out;
}

test.describe('Data export', () => {
  test('GET /export is a ZIP of your data with a manifest and README', async () => {
    const api = await getAuthedApi();
    const project = await createProject(api);
    const task = await createTask(api, project.id);

    const res = await api.get('/export');
    expect(res.status()).toBe(200);
    const headers = res.headers();
    expect(headers['content-type']).toBe('application/zip');
    expect(headers['content-disposition']).toMatch(
      /^attachment; filename="pm-export-\d{4}-\d{2}-\d{2}\.zip"$/,
    );
    expect(headers['cache-control']).toBe('no-store');

    const body = await res.body();
    expect(body.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04])); // PK\3\4
    const { files, json } = unpack(body);

    expect(files.has('README.md')).toBe(true);
    const manifest = json('manifest.json') as Manifest;
    expect(manifest.schemaVersion).toBe('1.0');
    expect(manifest.includes).toEqual({ embeddings: false, audit: true });
    expect(manifest.truncated).toEqual([]);

    // Every count is the length of its file, and our rows are in them.
    for (const [table, n] of Object.entries(manifest.counts)) {
      if (table === 'user') continue;
      expect(json(`${table}.json`) as unknown[], table).toHaveLength(n);
    }
    expect((json('projects.json') as { id: string }[]).map((p) => p.id)).toContain(project.id);
    expect((json('tasks.json') as { id: string }[]).map((t) => t.id)).toContain(task.id);
    expect((json('user.json') as { email: string }).email).toMatch(/\.test$/);
    await api.dispose();
  });

  test('no credentials, auth state or embeddings in any file', async () => {
    const api = await getAuthedApi();
    const { files, json } = unpack(await (await api.get('/export')).body());

    for (const auth of ['session', 'account', 'accounts', 'verification']) {
      expect(files.has(`${auth}.json`), auth).toBe(false);
    }
    for (const name of files.keys()) {
      // The manifest is metadata about the export (it has an `includes.embeddings` flag).
      if (!name.endsWith('.json') || name === 'manifest.json') continue;
      const keys = [...keysOf(json(name))];
      expect(
        keys.filter((k) => /token|password|secret|embedding/i.test(k)),
        name,
      ).toEqual([]);
    }
    await api.dispose();
  });

  test('options: dates narrow it, audit can be left out, bad input is a 400', async () => {
    const api = await getAuthedApi();
    const project = await createProject(api);
    await createTask(api, project.id);

    const future = new Date(Date.now() + 86_400_000).toISOString();
    const later = unpack(
      await (await api.get(`/export?dateFrom=${encodeURIComponent(future)}`)).body(),
    );
    expect(later.json('tasks.json') as unknown[]).toHaveLength(0);
    expect(later.json('projects.json') as unknown[]).toHaveLength(0);

    const noAudit = unpack(await (await api.get('/export?includeAudit=false')).body());
    expect(noAudit.files.has('audit_log.json')).toBe(false);
    expect((noAudit.json('manifest.json') as Manifest).includes.audit).toBe(false);

    expect((await api.get('/export?dateFrom=yesterday')).status()).toBe(400);
    await api.dispose();
  });

  test('another user exports only their own data', async () => {
    const api = await getAuthedApi();
    const project = await createProject(api);
    await api.dispose();

    // A second, empty account, signed in through the same test endpoint.
    const anon = await request.newContext({ baseURL: API_URL });
    const session = await anon.post('/test/auth/session', {
      data: { email: `export-${uniqueSuffix()}@raoly.test` },
    });
    const other = (await session.json()) as {
      userId: string;
      cookie: { name: string; value: string };
    };
    try {
      const res = await anon.get('/export', {
        headers: { cookie: `${other.cookie.name}=${encodeURIComponent(other.cookie.value)}` },
      });
      const { json } = unpack(await res.body());
      expect((json('user.json') as { id: string }).id).toBe(other.userId);
      const projects = json('projects.json') as { id: string }[];
      expect(projects.map((p) => p.id)).not.toContain(project.id);
      expect(projects).toHaveLength(0);
    } finally {
      await anon.post('/test/auth/cleanup', { data: { userId: other.userId } });
      await anon.dispose();
    }
  });

  test('Settings → Export JSON downloads the ZIP', async ({ page }) => {
    await page.goto('/settings');
    await waitForAppReady(page);
    const card = page.locator('section').filter({
      has: page.getByRole('heading', { name: 'Data & backups' }),
    });
    await card.getByRole('button', { name: 'Export JSON' }).click();

    const dialog = page.getByRole('dialog', { name: 'Export your data' });
    await expect(dialog.getByRole('switch', { name: /include audit log/i })).toBeChecked();
    await expect(
      dialog.getByRole('switch', { name: /include search embeddings/i }),
    ).not.toBeChecked();

    // A range that ends before it starts can't be submitted.
    await dialog.getByLabel('From', { exact: true }).fill('2026-02-01');
    await dialog.getByLabel('To', { exact: true }).fill('2026-01-01');
    await expect(dialog.getByText('The end date is before the start date.')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Download ZIP' })).toBeDisabled();
    await dialog.getByLabel('To', { exact: true }).fill('');
    await dialog.getByLabel('From', { exact: true }).fill('');

    const download = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Download ZIP' }).click();
    expect((await download).suggestedFilename()).toMatch(/^pm-export-\d{4}-\d{2}-\d{2}\.zip$/);
    await expect(dialog).toBeHidden();
  });
});
