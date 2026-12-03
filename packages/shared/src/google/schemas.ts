import { z } from 'zod';

import { zIsoDateTime } from '../common';

/**
 * Google API scopes asked for by "Connect Google" (Settings → Integrations).
 * Separate from sign-in, which asks only for `openid email profile`.
 * Least privilege: Gmail is send-only (digests, reminders), Drive is
 * read-only, and Calendar reads everything but writes only events (time
 * blocks), as the integrations design describes them.
 */
export const GOOGLE_SCOPES = {
  calendar: 'https://www.googleapis.com/auth/calendar.readonly',
  /** Create and delete events (time blocks); calendar.readonly can't write. */
  calendarEvents: 'https://www.googleapis.com/auth/calendar.events',
  tasks: 'https://www.googleapis.com/auth/tasks',
  gmailSend: 'https://www.googleapis.com/auth/gmail.send',
  drive: 'https://www.googleapis.com/auth/drive.readonly',
} as const;
export type GoogleScope = (typeof GOOGLE_SCOPES)[keyof typeof GOOGLE_SCOPES];
export const GOOGLE_API_SCOPES: readonly GoogleScope[] = Object.values(GOOGLE_SCOPES);

export const GOOGLE_SCOPE_LABELS: Record<GoogleScope, string> = {
  [GOOGLE_SCOPES.calendar]: 'Read calendar events',
  [GOOGLE_SCOPES.calendarEvents]: 'Create time blocks',
  [GOOGLE_SCOPES.tasks]: 'Read and write tasks',
  [GOOGLE_SCOPES.gmailSend]: 'Send email (digest, reminders)',
  [GOOGLE_SCOPES.drive]: 'Read Drive files',
};

/** GET /google/status. Never includes tokens. */
export const zGoogleConnectionStatus = z.object({
  connected: z.boolean(),
  email: z.string().nullable(),
  /** Exactly what Google granted (the user can untick scopes on the consent screen). */
  scopes: z.array(z.string()),
  connectedAt: zIsoDateTime.nullable(),
  tokenExpiresAt: zIsoDateTime.nullable(),
});
export type GoogleConnectionStatus = z.infer<typeof zGoogleConnectionStatus>;

/**
 * A path in the web app to land on after Google, e.g. "/settings/integrations".
 * Must start with one "/" (not "//" or "/\\"), so it can't point at another site.
 */
export const zReturnPath = z
  .string()
  .max(200)
  .regex(/^\/(?![/\\])[^\s]*$/, 'Must be a path in the app, like /settings/integrations');

/** POST /google/connect-start. The body is optional. */
export const zGoogleConnectStart = z.strictObject({
  returnTo: zReturnPath.optional(),
});
export type GoogleConnectStart = z.infer<typeof zGoogleConnectStart>;

export const zGoogleConnectStartResponse = z.object({
  /** Google's consent screen; navigate the whole page there. */
  authUrl: z.url(),
});
export type GoogleConnectStartResponse = z.infer<typeof zGoogleConnectStartResponse>;

/** `?error=` values the callback sends back to the web app. */
export const GOOGLE_CONNECT_ERRORS = [
  'access_denied',
  'oauth_failed',
  'state_expired',
  'session_mismatch',
  'no_refresh_token',
  'exchange_failed',
] as const;
export type GoogleConnectError = (typeof GOOGLE_CONNECT_ERRORS)[number];
