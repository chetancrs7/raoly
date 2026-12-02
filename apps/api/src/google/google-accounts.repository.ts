import { Injectable } from '@nestjs/common';
import { db, eq, type GoogleAccount, googleAccounts } from '@pm/db';
import type { GoogleConnectionStatus } from '@pm/shared';

import { GoogleConnectionEvents } from './google-connection-events';

export interface GoogleConnection {
  userId: string;
  email: string;
  accessToken: string;
  refreshToken: string;
  tokenExpiresAt: Date;
  scopes: string[];
}

/** The `google_accounts` table. Every query is scoped to one user. */
@Injectable()
export class GoogleAccountsRepository {
  constructor(private readonly events: GoogleConnectionEvents) {}

  async findByUserId(userId: string): Promise<GoogleAccount | null> {
    const rows = await db
      .select()
      .from(googleAccounts)
      .where(eq(googleAccounts.userId, userId))
      .limit(1);
    return rows.at(0) ?? null;
  }

  /** Connect, or reconnect: replaces the account and tokens, keeps `connectedAt`. */
  async upsert(c: GoogleConnection): Promise<void> {
    await db
      .insert(googleAccounts)
      .values(c)
      .onConflictDoUpdate({
        target: googleAccounts.userId,
        set: {
          email: c.email,
          accessToken: c.accessToken,
          refreshToken: c.refreshToken,
          tokenExpiresAt: c.tokenExpiresAt,
          scopes: c.scopes,
          updatedAt: new Date(),
        },
      });
  }

  /** After a refresh. Google may rotate the refresh token; keep the new one if so. */
  async updateTokens(
    userId: string,
    tokens: { accessToken: string; tokenExpiresAt: Date; refreshToken?: string },
  ): Promise<void> {
    await db
      .update(googleAccounts)
      .set({ ...tokens, updatedAt: new Date() })
      .where(eq(googleAccounts.userId, userId));
  }

  /** Forget the connection, then let modules drop the Google data they mirrored. */
  async delete(userId: string): Promise<void> {
    await db.delete(googleAccounts).where(eq(googleAccounts.userId, userId));
    await this.events.disconnected(userId);
  }
}

/** What the client may see: never a token. */
export function toStatus(row: GoogleAccount | null): GoogleConnectionStatus {
  if (!row) {
    return { connected: false, email: null, scopes: [], connectedAt: null, tokenExpiresAt: null };
  }
  return {
    connected: true,
    email: row.email,
    scopes: row.scopes,
    connectedAt: row.connectedAt.toISOString(),
    tokenExpiresAt: row.tokenExpiresAt.toISOString(),
  };
}
