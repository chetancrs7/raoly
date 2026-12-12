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
  // The same key also turns on the AI features (chat, task parsing, the
  // digest's weekly reflection).
  GEMINI_API_KEY: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().min(1).optional(),
  ),
  // Kill switch: 'false' turns the AI features off even with a key (RAG search is unaffected).
  ENABLE_AI: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.enum(['true', 'false']).optional(),
  ),
  // Which model serves the AI features: 'google' (Gemini, the default) or
  // 'vllm' (any OpenAI-compatible server: vLLM, Ollama, LM Studio, …).
  AI_PROVIDER: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.enum(['google', 'vllm']).default('google'),
  ),
  // With AI_PROVIDER=vllm: the server's OpenAI-compatible base URL, e.g. http://localhost:8000/v1.
  VLLM_BASE_URL: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.url({ protocol: /^https?$/ }).optional(),
  ),
  // With AI_PROVIDER=vllm: only if the server was started with --api-key.
  VLLM_API_KEY: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().optional(),
  ),
  // With AI_PROVIDER=vllm: the served model id; defaults to Qwen/Qwen2.5-7B-Instruct.
  VLLM_MODEL: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().max(200).optional(),
  ),
  // Gemini model for the AI features; defaults to gemini-2.5-flash.
  // Test only: 'true' mounts POST /test/auth/session for the E2E suite
  // (apps/web/e2e). Never set in production.
  ENABLE_TEST_AUTH: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.enum(['true', 'false']).optional(),
  ),
  AI_MODEL: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z
      .string()
      .regex(/^[a-z0-9][a-z0-9.-]{0,63}$/, 'A Gemini model id, e.g. gemini-2.5-flash')
      .optional(),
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
