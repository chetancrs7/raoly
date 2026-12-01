import { ApiClientError } from '@pm/api-client';
import { zApiError } from '@pm/shared';

/**
 * A readable message for anything a generated @pm/api-client call throws.
 * API errors carry the `ApiError` envelope; validation errors add per-field
 * details (`{ name: ['Too small'] }`), which are appended.
 */
export function getErrorMessage(err: unknown): string {
  if (err instanceof ApiClientError) {
    const parsed = zApiError.safeParse(err.body);
    if (parsed.success) {
      const { message, details } = parsed.data.error;
      const fields = Object.entries(details ?? {})
        .flatMap(([field, msgs]) =>
          Array.isArray(msgs) ? msgs.map((m) => `${field}: ${String(m)}`) : [],
        )
        .join(' · ');
      return fields ? `${message} (${fields})` : message;
    }
    return `Request failed (HTTP ${String(err.status)})`;
  }
  // fetch rejects with a TypeError when the API can't be reached at all.
  if (err instanceof TypeError) return "Can't reach the server. Check your connection.";
  if (err instanceof Error) return err.message;
  return 'Something went wrong';
}

/** True for a 404, or a 400 from a malformed id (the API validates ids as UUIDs). */
export function isNotFound(err: unknown): boolean {
  return err instanceof ApiClientError && (err.status === 404 || err.status === 400);
}
