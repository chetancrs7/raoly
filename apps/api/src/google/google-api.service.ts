import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import type { ApiError } from '@pm/shared';

import { GoogleAccountsRepository } from './google-accounts.repository';
import { errorMessage, GoogleGrantRevokedError, GoogleOAuthService } from './google-oauth.service';

/** Refresh this long before expiry, so a batch of calls never outlives its token. */
const REFRESH_MARGIN_MS = 5 * 60_000;

function notConnected(message: string): ForbiddenException {
  return new ForbiddenException({ error: { code: 'FORBIDDEN', message } } satisfies ApiError);
}

/**
 * The one way other modules call Google APIs (Tasks sync, Calendar, Gmail,
 * Drive). Inject it and ask for a token:
 *
 *   const token = await this.google.getAccessToken(userId);
 *   await fetch('https://tasks.googleapis.com/tasks/v1/users/@me/lists', {
 *     headers: { Authorization: `Bearer ${token}` },
 *   });
 *
 * The token is always valid for at least 5 more minutes; refreshing happens
 * here. Not connected, or access revoked at Google: a 403 FORBIDDEN (not a
 * 401, which the web app reads as "your session ended").
 */
@Injectable()
export class GoogleApiService {
  private readonly logger = new Logger(GoogleApiService.name);
  /** One refresh per user at a time; concurrent callers share it. */
  private readonly refreshing = new Map<string, Promise<string>>();

  constructor(
    private readonly accounts: GoogleAccountsRepository,
    private readonly oauth: GoogleOAuthService,
  ) {}

  async getAccessToken(userId: string): Promise<string> {
    const account = await this.accounts.findByUserId(userId);
    if (!account) throw notConnected('Google isn’t connected');

    if (account.tokenExpiresAt.getTime() - Date.now() > REFRESH_MARGIN_MS) {
      return account.accessToken;
    }

    const inFlight = this.refreshing.get(userId);
    if (inFlight) return inFlight;
    const refresh = this.refresh(userId, account.refreshToken).finally(() => {
      this.refreshing.delete(userId);
    });
    this.refreshing.set(userId, refresh);
    return refresh;
  }

  /** Whether the user has connected Google, and with which scopes. */
  async grantedScopes(userId: string): Promise<string[] | null> {
    const account = await this.accounts.findByUserId(userId);
    return account ? account.scopes : null;
  }

  /** The connected Google account's address and scopes (never tokens), or null. */
  async connectedAccount(userId: string): Promise<{ email: string; scopes: string[] } | null> {
    const account = await this.accounts.findByUserId(userId);
    return account ? { email: account.email, scopes: account.scopes } : null;
  }

  private async refresh(userId: string, refreshToken: string): Promise<string> {
    try {
      const fresh = await this.oauth.refresh(refreshToken);
      await this.accounts.updateTokens(userId, {
        accessToken: fresh.access_token,
        tokenExpiresAt: new Date(Date.now() + fresh.expires_in * 1000),
        refreshToken: fresh.refresh_token,
      });
      this.logger.log(`Refreshed the Google token for user ${userId}`);
      return fresh.access_token;
    } catch (err) {
      if (err instanceof GoogleGrantRevokedError) {
        // The grant is gone for good: drop it, so Settings shows "Connect".
        await this.accounts.delete(userId);
        this.logger.warn(`Google access was revoked for user ${userId}; disconnected`);
        throw notConnected('Google access was revoked. Connect Google again in Settings.');
      }
      // Network trouble or Google down: keep the connection, let the caller retry.
      this.logger.error(`Google token refresh failed for user ${userId}: ${errorMessage(err)}`);
      throw err;
    }
  }
}
