import { Injectable } from '@nestjs/common';
import { and, asc, db, eq, savedViews, sql } from '@pm/db';
import type {
  CreateSavedViewInput,
  SavedView,
  SavedViewRoute,
  UpdateSavedViewInput,
} from '@pm/shared';

type Row = typeof savedViews.$inferSelect;
type Patch = Partial<typeof savedViews.$inferInsert>;

/** Queries for `saved_views`, always scoped to the user: another user's view is a missing one. */
@Injectable()
export class SavedViewsRepository {
  /** In page order (position, then age). */
  async list(userId: string, route?: SavedViewRoute): Promise<SavedView[]> {
    const rows = await db
      .select()
      .from(savedViews)
      .where(and(eq(savedViews.userId, userId), route ? eq(savedViews.route, route) : undefined))
      .orderBy(asc(savedViews.route), asc(savedViews.position), asc(savedViews.createdAt))
      .limit(200);
    return rows.map(toView);
  }

  /** Appended after the page's other views. A duplicate name throws a unique violation. */
  async create(userId: string, input: CreateSavedViewInput): Promise<SavedView> {
    const next = sql<number>`(select coalesce(max(${savedViews.position}) + 1, 0)
      from ${savedViews} where ${savedViews.userId} = ${userId} and ${savedViews.route} = ${input.route})`;
    const row = (
      await db
        .insert(savedViews)
        .values({
          userId,
          route: input.route,
          name: input.name,
          query: input.query,
          pinned: input.pinned,
          position: next,
        })
        .returning()
    ).at(0);
    if (!row) throw new Error('Saved view insert returned no row');
    return toView(row);
  }

  /** Only the fields given change. Null if missing or not the user's. */
  async update(userId: string, id: string, input: UpdateSavedViewInput): Promise<SavedView | null> {
    const patch: Patch = { updatedAt: new Date() };
    if (input.name !== undefined) patch.name = input.name;
    if (input.query !== undefined) patch.query = input.query;
    if (input.pinned !== undefined) patch.pinned = input.pinned;
    if (input.position !== undefined) patch.position = input.position;
    const row = (
      await db
        .update(savedViews)
        .set(patch)
        .where(and(eq(savedViews.id, id), eq(savedViews.userId, userId)))
        .returning()
    ).at(0);
    return row ? toView(row) : null;
  }

  async delete(userId: string, id: string): Promise<boolean> {
    const rows = await db
      .delete(savedViews)
      .where(and(eq(savedViews.id, id), eq(savedViews.userId, userId)))
      .returning({ id: savedViews.id });
    return rows.length > 0;
  }
}

function toView(row: Row): SavedView {
  return {
    id: row.id,
    route: row.route,
    name: row.name,
    query: row.query,
    icon: row.icon,
    pinned: row.pinned,
    position: row.position,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
