// Load apps/api/.env into process.env if it exists (Node's built-in loader;
// variables already set in the shell take precedence). Validation comes later.
try {
  process.loadEnvFile('.env');
} catch {
  // No .env file: fall back to the defaults below.
}

export const env = Object.freeze({
  PORT: Number(process.env.PORT ?? 3001),
  DATABASE_URL: process.env.DATABASE_URL ?? 'postgresql://pm:pm@localhost:5432/pm',
  REDIS_URL: process.env.REDIS_URL ?? 'redis://localhost:6379',
});
