import { Injectable } from '@nestjs/common';
import { db, eq, type GithubAccount, githubAccounts } from '@pm/db';
import type { GithubConnectionStatus } from '@pm/shared';

export interface GithubIdentity {
  githubUserId: string;
  username: string;
  avatarUrl: string | null;
  scopes: string[];
}

/** `github_accounts`: one token per user. */
@Injectable()
export class GithubAccountsRepository {
  async findByUserId(userId: string): Promise<GithubAccount | null> {
    const rows = await db
      .select()
      .from(githubAccounts)
      .where(eq(githubAccounts.userId, userId))
      .limit(1);
    return rows.at(0) ?? null;
  }

  /** Connecting again replaces the token (and keeps the first connected date). */
  async upsert(userId: string, accessToken: string, who: GithubIdentity): Promise<GithubAccount> {
    const values = { ...who, accessToken, updatedAt: new Date() };
    const rows = await db
      .insert(githubAccounts)
      .values({ userId, ...values })
      .onConflictDoUpdate({ target: githubAccounts.userId, set: values })
      .returning();
    const row = rows.at(0);
    if (!row) throw new Error('Upsert returned no row');
    return row;
  }

  /** True if there was a token to remove. */
  async delete(userId: string): Promise<boolean> {
    const rows = await db
      .delete(githubAccounts)
      .where(eq(githubAccounts.userId, userId))
      .returning({ id: githubAccounts.id });
    return rows.length > 0;
  }
}

export function toStatus(row: GithubAccount | null): GithubConnectionStatus {
  if (!row) {
    return { connected: false, username: null, avatarUrl: null, scopes: [], connectedAt: null };
  }
  return {
    connected: true,
    username: row.username,
    avatarUrl: row.avatarUrl,
    scopes: row.scopes,
    connectedAt: row.connectedAt.toISOString(),
  };
}
