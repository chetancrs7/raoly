import { z } from 'zod';

const baseWebEnvSchema = z.object({
  NEXT_PUBLIC_API_URL: z.url(),
  // Firebase web config — no dev defaults, it can't be faked.
  NEXT_PUBLIC_FIREBASE_API_KEY: z.string().min(1),
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: z.string().min(1),
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: z.string().min(1),
  NEXT_PUBLIC_FIREBASE_APP_ID: z.string().min(1),
});

const devWebEnvSchema = baseWebEnvSchema.extend({
  NEXT_PUBLIC_API_URL: z.url().default('http://localhost:3001'),
});

export const webEnvKeys = Object.keys(baseWebEnvSchema.shape) as Array<
  keyof typeof baseWebEnvSchema.shape
>;

export type WebEnv = z.infer<typeof baseWebEnvSchema>;

export function parseWebEnv(raw: Record<string, string | undefined>): WebEnv {
  const schema = process.env.NODE_ENV === 'production' ? baseWebEnvSchema : devWebEnvSchema;
  const result = schema.safeParse(raw);
  if (!result.success) {
    const formatted = result.error.issues
      .map((i) => `  ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid web environment:\n${formatted}`);
  }
  return result.data;
}
