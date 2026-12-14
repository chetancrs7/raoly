import { resolve } from 'node:path';

import { runMigrations } from '@pm/db/migrate';

/**
 * The production image's migrate step: `node dist/migrate.js`, a third
 * webpack entry, so it runs with plain Node (no drizzle-kit, no TypeScript).
 * Needs only DATABASE_URL. The SQL files are in ./drizzle next to dist/
 * (where the image copies packages/db/drizzle); MIGRATIONS_DIR overrides.
 */
async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  const folder = resolve(process.env.MIGRATIONS_DIR ?? resolve(__dirname, '../drizzle'));
  const started = Date.now();
  console.log(`Applying migrations from ${folder}`);
  await runMigrations(url, folder);
  console.log(`Migrations up to date (${String(Date.now() - started)} ms)`);
}

main().catch((err: unknown) => {
  console.error('Migration failed:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
