import { env } from './env';

/**
 * BetterAuth's base URL. With `NEXT_PUBLIC_API_URL` set (dev, E2E) the API
 * has its own origin: `http://localhost:3001/api/auth`. Empty (production
 * behind Caddy) it's the same origin: Caddy passes `/api/auth/*` to the API
 * unchanged (other `/api/*` paths lose the prefix; see the api-client's
 * apiUrl). On the server, for the session check in server components, there
 * is no browser origin, so it calls the API container at `API_INTERNAL_URL`.
 */
export function authBase(): string {
  if (env.NEXT_PUBLIC_API_URL) return `${env.NEXT_PUBLIC_API_URL}/api/auth`;
  if (typeof window !== 'undefined') return `${window.location.origin}/api/auth`;
  return `${process.env.API_INTERNAL_URL || 'http://localhost:3001'}/api/auth`;
}
