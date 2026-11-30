export { db, queryClient } from './client';
export * from './schema';

// Query operators for consumers (apps/api) so they build queries against the
// same drizzle-orm instance as the schema, without depending on drizzle-orm.
export { and, asc, count, desc, eq, ilike, isNull, ne, or, type SQL, sql } from 'drizzle-orm';
