import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import * as schema from './schema';

const connectionString = process.env.DATABASE_URL ?? 'postgresql://pm:pm@localhost:5432/pm';

// Connection is created once at module load. In NestJS, this will be
// wrapped in a provider later — for now, `client.ts` is importable from
// any Node context that needs it (scripts, migrations, future modules).
const queryClient = postgres(connectionString, { max: 10 });

export const db = drizzle(queryClient, { schema });
export { queryClient };
