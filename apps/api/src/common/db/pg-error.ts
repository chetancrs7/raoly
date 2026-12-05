/** Postgres error codes the API reacts to. */
export const PG_UNIQUE_VIOLATION = '23505';

/**
 * The Postgres error code (SQLSTATE) of a failed query, if it is one. Drizzle
 * wraps driver errors in `DrizzleQueryError`, with the driver's error (and its
 * `code`) as `cause`, so both levels are checked.
 */
export function pgErrorCode(err: unknown): string | undefined {
  for (let e: unknown = err, depth = 0; e && depth < 3; depth++) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) return code;
    e = (e as { cause?: unknown }).cause;
  }
  return undefined;
}
