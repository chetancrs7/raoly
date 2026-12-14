import { readFileSync } from 'node:fs';

import { apiEnvKeys } from '@pm/env/api';
import { webEnvKeys } from '@pm/env/web';

// NODE_ENV is runtime-controlled; it does not belong in .env.example files.
const IGNORED = new Set(['NODE_ENV']);

function parseEnvExampleKeys(path: string): string[] {
  try {
    const content = readFileSync(path, 'utf8');
    return content
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith('#'))
      .map((line) => line.split('=')[0].trim());
  } catch {
    return [];
  }
}

function diff(file: string, expected: string[], actual: string[]): boolean {
  const expectedSet = new Set(expected.filter((k) => !IGNORED.has(k)));
  const actualSet = new Set(actual);
  const missing = [...expectedSet].filter((k) => !actualSet.has(k));
  const extra = [...actualSet].filter((k) => !expectedSet.has(k));

  if (missing.length === 0 && extra.length === 0) {
    console.log(`✓ ${file} in sync (${String(actualSet.size)} keys)`);
    return true;
  }

  if (missing.length > 0) {
    console.error(`✗ ${file} is missing keys:`);
    missing.forEach((k) => console.error(`    - ${k}`));
  }
  if (extra.length > 0) {
    console.warn(`⚠ ${file} has keys not in the schema (warn only):`);
    extra.forEach((k) => console.warn(`    + ${k}`));
  }
  return missing.length === 0;
}

// Production (secrets.env, docker-compose.prod.yml): every API and web key
// (NEXT_PUBLIC_API_URL listed empty: same origin behind Caddy), the Postgres
// and Redis passwords the containers need, and the Cloudflare Tunnel token
// and hostname. Never ENABLE_TEST_AUTH.
const PROD_ONLY = [
  'POSTGRES_USER',
  'POSTGRES_PASSWORD',
  'POSTGRES_DB',
  'REDIS_PASSWORD',
  'CLOUDFLARE_TUNNEL_TOKEN',
  'PUBLIC_HOSTNAME',
];
const prodExpected = [
  ...apiEnvKeys.filter((k) => k !== 'ENABLE_TEST_AUTH'),
  ...webEnvKeys,
  ...PROD_ONLY,
];
const prodKeys = parseEnvExampleKeys('secrets.env.example');

// Run every check so all drift is reported in one pass.
const apiOk = diff(
  'apps/api/.env.example',
  [...apiEnvKeys],
  parseEnvExampleKeys('apps/api/.env.example'),
);
const webOk = diff(
  'apps/web/.env.example',
  [...webEnvKeys],
  parseEnvExampleKeys('apps/web/.env.example'),
);
const prodOk = diff('secrets.env.example', prodExpected, prodKeys);
const noTestAuth = !prodKeys.includes('ENABLE_TEST_AUTH');
if (!noTestAuth) console.error('✗ secrets.env.example must not set ENABLE_TEST_AUTH');

if (!apiOk || !webOk || !prodOk || !noTestAuth) process.exit(1);
