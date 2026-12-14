import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

/**
 * Applies the committed SQL migrations in `migrationsFolder` in order, and
 * nothing else (production never uses `db:push`). Same bookkeeping as
 * `pnpm db:migrate` (drizzle.__drizzle_migrations), so either can follow the
 * other. Its own single connection, closed when done; importing this never
 * opens the app's pool.
 */
export async function runMigrations(databaseUrl: string, migrationsFolder: string): Promise<void> {
  const client = postgres(databaseUrl, { max: 1, onnotice: () => undefined });
  try {
    await migrate(drizzle(client), { migrationsFolder });
  } finally {
    await client.end();
  }
}
