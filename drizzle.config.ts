import 'dotenv/config';

import path from 'node:path';

import { defineConfig } from 'drizzle-kit';

// drizzle-kit resolves `schema` and `out` against the current working
// directory, and globs them (so they need forward slashes, even on Windows).
// Anchor them to this file so the config works both from the repo root and via
// `pnpm --filter @pm/db db:*`, which runs inside packages/db.
const fromHere = (...segments: string[]) =>
  path
    .relative(process.cwd(), path.join(__dirname, ...segments))
    .split(path.sep)
    .join('/');

export default defineConfig({
  dialect: 'postgresql',
  schema: fromHere('packages', 'db', 'src', 'schema', 'index.ts'),
  out: fromHere('packages', 'db', 'drizzle'),
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'postgresql://pm:pm@localhost:5432/pm',
  },
  verbose: true,
  strict: true,
});
