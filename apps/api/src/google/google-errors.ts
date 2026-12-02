/** Helpers for errors from Google's API SDKs (gaxios), shared by every Google integration. */

/** The HTTP status of a failed Google call, if it got that far. */
export function googleStatus(err: unknown): number | undefined {
  if (typeof err !== 'object' || err === null) return undefined;
  const e = err as { status?: unknown; response?: { status?: unknown } };
  if (typeof e.status === 'number') return e.status;
  if (typeof e.response?.status === 'number') return e.response.status;
  return undefined;
}

/** "Google 403: Google Tasks API has not been used…", short enough for a toast. */
export function googleErrorMessage(err: unknown): string {
  const status = googleStatus(err);
  const message = err instanceof Error ? err.message : String(err);
  return (status ? `Google ${String(status)}: ${message}` : message).slice(0, 300);
}
