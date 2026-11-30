import { execSync } from 'node:child_process';

// Drops every table, re-applies the committed migrations, re-seeds.
// Local dev only — never run this against production.

function run(cmd: string) {
  console.log(`$ ${cmd}`);
  execSync(cmd, { stdio: 'inherit', cwd: process.cwd() });
}

async function dropEverything(url: string) {
  // Imported lazily so the production guard below runs before any DB client
  // exists. Uses its own short-lived connection.
  const { default: postgres } = await import('postgres');
  const sql = postgres(url, { max: 1, onnotice: () => undefined });
  try {
    // Drop tables, not the public schema: dropping the schema would also drop
    // the vector/pgcrypto/uuid-ossp extensions created by docker/postgres/init.sql.
    const rows = await sql<{ tablename: string }[]>`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public'
    `;
    if (rows.length > 0) {
      const list = rows.map((r) => `"${r.tablename}"`).join(', ');
      await sql.unsafe(`DROP TABLE ${list} CASCADE`);
    }
    // drizzle-kit migrate keeps its journal in the "drizzle" schema.
    await sql`DROP SCHEMA IF EXISTS drizzle CASCADE`;
    console.log(`  ✓ dropped ${String(rows.length)} tables`);
  } finally {
    await sql.end();
  }
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('db:reset refuses to run with NODE_ENV=production');
  }

  const url = process.env.DATABASE_URL ?? 'postgresql://pm:pm@localhost:5432/pm';
  console.log(`⚠️  This will DROP all tables in: ${url}`);
  console.log('   Press Ctrl+C within 3 seconds to cancel…');
  await new Promise((resolve) => setTimeout(resolve, 3000));

  await dropEverything(url);
  run('pnpm --filter @pm/db db:migrate');
  run('pnpm --filter @pm/db db:seed');
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
