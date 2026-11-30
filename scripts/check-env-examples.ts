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

function diff(name: string, expected: string[], actual: string[]): boolean {
  const expectedSet = new Set(expected.filter((k) => !IGNORED.has(k)));
  const actualSet = new Set(actual);
  const missing = [...expectedSet].filter((k) => !actualSet.has(k));
  const extra = [...actualSet].filter((k) => !expectedSet.has(k));

  if (missing.length === 0 && extra.length === 0) {
    console.log(`✓ ${name}/.env.example in sync (${actualSet.size} keys)`);
    return true;
  }

  if (missing.length > 0) {
    console.error(`✗ ${name}: .env.example is missing keys:`);
    missing.forEach((k) => console.error(`    - ${k}`));
  }
  if (extra.length > 0) {
    console.warn(`⚠ ${name}: .env.example has keys not in schema (warn only):`);
    extra.forEach((k) => console.warn(`    + ${k}`));
  }
  return missing.length === 0;
}

// Run both checks so every drift is reported in one pass.
const apiOk = diff('apps/api', [...apiEnvKeys], parseEnvExampleKeys('apps/api/.env.example'));
const webOk = diff('apps/web', [...webEnvKeys], parseEnvExampleKeys('apps/web/.env.example'));

if (!apiOk || !webOk) process.exit(1);
