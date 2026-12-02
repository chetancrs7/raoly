import { Injectable, Logger } from '@nestjs/common';
import { GOOGLE_API_SCOPES } from '@pm/shared';

import { env } from '../env';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';
/** A slow Google must not hang a request. */
const TIMEOUT_MS = 10_000;

/** What Google's token endpoint returns. */
export interface GoogleTokenResponse {
  access_token: string;
  /** On a code exchange with access_type=offline; sometimes on a refresh (rotation). */
  refresh_token?: string;
  /** Seconds. */
  expires_in: number;
  /** Space-separated, as granted. */
  scope: string;
  token_type: 'Bearer';
  id_token?: string;
}

/** The refresh token no longer works (revoked at Google, expired, or the app was removed). */
export class GoogleGrantRevokedError extends Error {
  constructor() {
    super('Google refresh token is no longer valid');
    this.name = 'GoogleGrantRevokedError';
  }
}

/**
 * The OAuth dance with Google for API access: the consent URL, the code
 * exchange, refreshing and revoking. Talks to Google only; storage is the
 * repository's job.
 */
@Injectable()
export class GoogleOAuthService {
  private readonly logger = new Logger(GoogleOAuthService.name);

  /** Must be listed as an authorized redirect URI on the Google OAuth client. */
  redirectUri(): string {
    return `${env.BETTER_AUTH_URL}/google/callback`;
  }

  /**
   * The consent URL. `state` is the single-use token from GoogleStateService.
   * - access_type=offline: Google returns a refresh token (access tokens last 1h).
   * - prompt=consent: always show the consent screen, so a reconnect gets a
   *   new refresh token too.
   * - openid email: so the userinfo call can name the connected account,
   *   whichever Google account is picked.
   */
  buildAuthUrl(state: string): string {
    const params = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      redirect_uri: this.redirectUri(),
      response_type: 'code',
      scope: ['openid', 'email', ...GOOGLE_API_SCOPES].join(' '),
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      state,
    });
    return `${AUTH_URL}?${params.toString()}`;
  }

  exchangeCode(code: string): Promise<GoogleTokenResponse> {
    return this.tokenRequest({
      code,
      redirect_uri: this.redirectUri(),
      grant_type: 'authorization_code',
    });
  }

  /** Throws GoogleGrantRevokedError when Google says the refresh token is dead. */
  refresh(refreshToken: string): Promise<GoogleTokenResponse> {
    return this.tokenRequest({ refresh_token: refreshToken, grant_type: 'refresh_token' });
  }

  /** Best-effort: a failure is logged, never thrown (the local row goes anyway). */
  async revoke(token: string): Promise<void> {
    try {
      const res = await fetch(REVOKE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        // In the body, not the query string, so it stays out of access logs.
        body: new URLSearchParams({ token }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) this.logger.warn(`Google token revoke returned ${String(res.status)}`);
    } catch (err) {
      this.logger.warn(`Google token revoke failed: ${errorMessage(err)}`);
    }
  }

  /** The connected Google account's email (needs the `openid email` scopes). */
  async getEmail(accessToken: string): Promise<string> {
    const res = await fetch(USERINFO_URL, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Google userinfo failed: ${String(res.status)}`);
    const data = (await res.json()) as { email?: unknown };
    if (typeof data.email !== 'string') throw new Error('Google userinfo has no email');
    return data.email;
  }

  private async tokenRequest(params: Record<string, string>): Promise<GoogleTokenResponse> {
    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        ...params,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      const text = await res.text();
      // Google's error body names the error, never a token.
      this.logger.warn(`Google ${params.grant_type} failed: ${String(res.status)} ${text}`);
      if (res.status === 400 && text.includes('invalid_grant')) throw new GoogleGrantRevokedError();
      throw new Error(`Google token request failed: ${String(res.status)}`);
    }
    return (await res.json()) as GoogleTokenResponse;
  }
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
