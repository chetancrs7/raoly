import { Injectable } from '@nestjs/common';
import { dashboardLayouts, db, eq } from '@pm/db';

/** A saved layout as stored: ids are checked against today's list on read. */
export interface StoredLayout {
  widgets: { id: string; visible: boolean }[];
}

/** `dashboard_layouts`: at most one row per user (the user is the key). */
@Injectable()
export class DashboardLayoutRepository {
  async findByUserId(userId: string): Promise<StoredLayout | null> {
    const row = (
      await db
        .select({ layout: dashboardLayouts.layout })
        .from(dashboardLayouts)
        .where(eq(dashboardLayouts.userId, userId))
        .limit(1)
    ).at(0);
    return row?.layout ?? null;
  }

  async upsert(userId: string, layout: StoredLayout): Promise<void> {
    await db
      .insert(dashboardLayouts)
      .values({ userId, layout })
      .onConflictDoUpdate({
        target: dashboardLayouts.userId,
        set: { layout, updatedAt: new Date() },
      });
  }

  async delete(userId: string): Promise<void> {
    await db.delete(dashboardLayouts).where(eq(dashboardLayouts.userId, userId));
  }
}
