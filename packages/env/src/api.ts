import { z } from 'zod';

// Base schema — every field required. This is what production enforces.
const baseApiEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive(),
  DATABASE_URL: z.url(),
  REDIS_URL: z.url(),
});

// Dev schema — same fields, but with convenient localhost defaults so a
// fresh clone runs `pnpm dev` with zero .env setup.
const devApiEnvSchema = baseApiEnvSchema.extend({
  PORT: z.coerce.number().int().positive().default(3001),
  DATABASE_URL: z.url().default('postgresql://pm:pm@localhost:5432/pm'),
  REDIS_URL: z.url().default('redis://localhost:6379'),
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
