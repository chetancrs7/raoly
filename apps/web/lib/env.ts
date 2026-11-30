import { parseWebEnv } from '@pm/env/web';

// NEXT_PUBLIC_* vars must be referenced statically for Next.js to inline
// them at build time. Do not use dynamic access (process.env[key]).
export const env = parseWebEnv({
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
});
