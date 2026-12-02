import { generateKeyPairSync, randomBytes } from 'node:crypto';

/**
 * Booting AppModule validates the API env and initialises Firebase Admin and
 * BetterAuth, but building the OpenAPI document never uses those values. Fill
 * in throwaway ones for anything unset, so spec generation needs no .env and
 * no secrets (CI). Nothing connects: no port, no DB or Redis queries.
 *
 * Must be imported before anything that reads the env (see generate.ts).
 */
const placeholders: Record<string, () => string> = {
  NODE_ENV: () => 'development',
  BETTER_AUTH_SECRET: () => randomBytes(32).toString('base64'),
  GOOGLE_CLIENT_ID: () => 'openapi-placeholder',
  GOOGLE_CLIENT_SECRET: () => 'openapi-placeholder',
  FIREBASE_PROJECT_ID: () => 'openapi-placeholder',
  FIREBASE_CLIENT_EMAIL: () => 'openapi@placeholder.iam.gserviceaccount.com',
  // Firebase Admin parses the key on startup, so it has to be a real one.
  FIREBASE_PRIVATE_KEY: () =>
    generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    }).privateKey,
};

for (const [key, make] of Object.entries(placeholders)) {
  process.env[key] ??= make();
}

// No queues, workers or schedulers while building the spec (see mode.ts).
process.env.PM_OPENAPI_ONLY = '1';
