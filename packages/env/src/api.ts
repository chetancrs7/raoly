import { z } from 'zod';

// Base schema — every field required. This is what production enforces.
const baseApiEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive(),
  DATABASE_URL: z.url(),
  REDIS_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32), // openssl rand -base64 32
  BETTER_AUTH_URL: z.url(), // http://localhost:3001
  WEB_URL: z.url(), // http://localhost:3000
  CORS_ORIGIN: z.url(), // http://localhost:3000 (usually same as WEB_URL)
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  FIREBASE_PROJECT_ID: z.string().min(1),
  FIREBASE_CLIENT_EMAIL: z.email(),
  // Contains literal `\n` sequences from .env; un-escaped in src/firebase, not here.
  FIREBASE_PRIVATE_KEY: z.string().min(1),
  // Optional: turns on Drive RAG (semantic search over attached files).
  // Missing or empty = off; everything else still works.
  GEMINI_API_KEY: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().min(1).optional(),
  ),
});

// Dev schema — same fields, with localhost defaults for everything that has a
// safe default. Secrets (BETTER_AUTH_SECRET, GOOGLE_*) have none: they must be
// set in apps/api/.env even in dev.
const devApiEnvSchema = baseApiEnvSchema.extend({
  PORT: z.coerce.number().int().positive().default(3001),
  DATABASE_URL: z.url().default('postgresql://pm:pm@localhost:5432/pm'),
  REDIS_URL: z.url().default('redis://localhost:6379'),
  BETTER_AUTH_URL: z.url().default('http://localhost:3001'),
  WEB_URL: z.url().default('http://localhost:3000'),
  CORS_ORIGIN: z.url().default('http://localhost:3000'),
});

export const apiEnvKeys = Object.keys(baseApiEnvSchema.shape) as Array<
  keyof typeof baseApiEnvSchema.shape
>;

export type ApiEnv = z.infer<typeof baseApiEnvSchema>;

export function parseApiEnv(raw: NodeJS.ProcessEnv): ApiEnv {
  const schema = raw.NODE_ENV === 'production' ? baseApiEnvSchema : devApiEnvSchema;
  const result = schema.safeParse(raw);
  if (!result.success) {
    const formatted = result.error.issues
      .map((i) => `  ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid API environment:\n${formatted}`);
  }
  return result.data;
}
