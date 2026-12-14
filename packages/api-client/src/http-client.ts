/**
 * The fetch every generated function and hook goes through.
 * - Sends the BetterAuth session cookie (`credentials: 'include'`).
 * - Prefixes relative paths with the API base URL.
 * - Resolves to the parsed JSON body (undefined for 204); throws
 *   ApiClientError for any non-2xx response.
 */

/**
 * NEXT_PUBLIC_API_URL is inlined by Next.js at build time (it must be read
 * as this exact static expression). The web app validates it in lib/env.ts.
 * Empty means same origin (production behind Caddy): `/api/…` in the
 * browser, which Caddy forwards to the API without the prefix, and the API
 * container (`API_INTERNAL_URL`) on the server.
 */
function apiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL;
  if (configured) return configured;
  // Dev without a value: the dev API, as lib/env.ts defaults it.
  if (process.env.NODE_ENV !== 'production') return 'http://localhost:3001';
  if (typeof window !== 'undefined') return '/api';
  return process.env.API_INTERNAL_URL || 'http://localhost:3001';
}

/**
 * A non-2xx response. `body` is the parsed JSON body — for API errors the
 * `@pm/shared` ApiError envelope `{ error: { code, message, details? } }` —
 * or null when the body isn't JSON.
 */
export class ApiClientError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, body: unknown) {
    super(errorMessage(body) ?? `HTTP ${String(status)}`);
    this.name = 'ApiClientError';
    this.status = status;
    this.body = body;
  }
}

export const customFetch = async <T>(url: string, options: RequestInit = {}): Promise<T> => {
  const headers = new Headers(options.headers);
  // Only when there is a body: a Content-Type on a GET would force a CORS
  // preflight for every read.
  if (options.body != null && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  // Writes carry the browser's time zone, so background work (Google Tasks
  // due dates) knows which calendar day "due" means. Only on writes, which
  // send a preflight anyway; on a GET it would force one.
  const method = (options.method ?? 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    const timeZone = browserTimeZone();
    if (timeZone) headers.set('X-Time-Zone', timeZone);
  }

  const res = await fetch(/^https?:\/\//.test(url) ? url : `${apiBaseUrl()}${url}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  const text = await res.text();
  const body: unknown = text ? parseJson(text) : undefined;

  if (!res.ok) throw new ApiClientError(res.status, body ?? null);
  return body as T;
};

/** An API URL for a path (same-origin `/api/…` in production), for streams and links. */
export function apiUrl(path: string): string {
  return /^https?:\/\//.test(path) ? path : `${apiBaseUrl()}${path}`;
}

/** Headers a write sends: JSON body and the browser's time zone (see customFetch). */
export function apiWriteHeaders(): Headers {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  const timeZone = browserTimeZone();
  if (timeZone) headers.set('X-Time-Zone', timeZone);
  return headers;
}

function browserTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** The envelope's message, if the body is an ApiError. */
function errorMessage(body: unknown): string | undefined {
  if (typeof body !== 'object' || body === null || !('error' in body)) return undefined;
  const { error } = body;
  if (typeof error !== 'object' || error === null || !('message' in error)) return undefined;
  return typeof error.message === 'string' ? error.message : undefined;
}
