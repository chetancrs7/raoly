import { type ApiEnv, parseApiEnv } from '@pm/env/api';
import { config } from 'dotenv';

// Load .env BEFORE parsing. In production (Docker), no .env file exists
// and env vars are injected directly — dotenv silently no-ops.
config({ quiet: true });

export const env: ApiEnv = parseApiEnv(process.env);
