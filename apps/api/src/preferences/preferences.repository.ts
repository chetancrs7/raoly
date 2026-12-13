import { Injectable } from '@nestjs/common';
import { db, eq, userPreferences, type UserPreferencesRow } from '@pm/db';
import type { UpdatePreferencesInput } from '@pm/shared';

@Injectable()
export class PreferencesRepository {
  async find(userId: string): Promise<UserPreferencesRow | null> {
    const rows = await db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);
    return rows.at(0) ?? null;
  }

  /** Insert on first change (column defaults fill the rest), update after. */
  async upsert(userId: string, patch: UpdatePreferencesInput): Promise<UserPreferencesRow> {
    const now = new Date();
    const rows = await db
      .insert(userPreferences)
      .values({ userId, ...patch, createdAt: now, updatedAt: now })
      .onConflictDoUpdate({ target: userPreferences.userId, set: { ...patch, updatedAt: now } })
      .returning();
    const row = rows.at(0);
    if (!row) throw new Error('Preferences upsert returned no row');
    return row;
  }
}
