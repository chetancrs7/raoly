import { Injectable } from '@nestjs/common';
import { and, count, db, desc, eq, ilike, ne, projects, type SQL, sql } from '@pm/db';
import type {
  CreateProjectInput,
  Project,
  ProjectFilter,
  SearchProjectResult,
  UpdateProjectInput,
} from '@pm/shared';

import { escapeLike } from '../common/db/escape-like';

type ProjectRow = typeof projects.$inferSelect;
// Column values, or SQL evaluated by Postgres (e.g. coalesce on archived_at).
type ProjectPatch = {
  [K in keyof typeof projects.$inferInsert]?: (typeof projects.$inferInsert)[K] | SQL;
};

/**
 * Every Drizzle query for projects lives here; the service stays query-free.
 * Every query is scoped to `userId`, so ownership is enforced by the data
 * layer: another user's project is indistinguishable from a missing one.
 */
@Injectable()
export class ProjectsRepository {
  /**
   * Your projects, archived ones included, whose name contains `query` (any
   * case, wildcards taken literally), most recently updated first.
   */
  async search(userId: string, query: string, limit: number): Promise<SearchProjectResult[]> {
    return db
      .select({
        id: projects.id,
        name: projects.name,
        color: projects.color,
        status: projects.status,
      })
      .from(projects)
      .where(and(eq(projects.userId, userId), ilike(projects.name, `%${escapeLike(query)}%`)))
      .orderBy(desc(projects.updatedAt), desc(projects.id))
      .limit(limit);
  }

  /**
   * Newest first. `status` filters exactly; without it archived projects are
   * hidden. `search` is a case-insensitive substring match on the name.
   */
  async list(
    userId: string,
    filter: ProjectFilter,
    page: number,
    pageSize: number,
  ): Promise<{ items: Project[]; total: number }> {
    const where = and(
      eq(projects.userId, userId),
      filter.status ? eq(projects.status, filter.status) : ne(projects.status, 'archived'),
      filter.search ? ilike(projects.name, `%${escapeLike(filter.search)}%`) : undefined,
    );

    const [rows, totals] = await Promise.all([
      db
        .select()
        .from(projects)
        .where(where)
        // id breaks ties so pages never overlap when timestamps are equal
        .orderBy(desc(projects.createdAt), desc(projects.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db.select({ total: count() }).from(projects).where(where),
    ]);

    return { items: rows.map(toProject), total: totals[0]?.total ?? 0 };
  }

  async findById(userId: string, projectId: string): Promise<Project | null> {
    const row = (
      await db
        .select()
        .from(projects)
        .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
        .limit(1)
    ).at(0);
    return row ? toProject(row) : null;
  }

  async create(userId: string, input: CreateProjectInput): Promise<Project> {
    const row = (
      await db
        .insert(projects)
        .values({
          userId,
          name: input.name,
          description: input.description ?? null,
          color: input.color ?? null,
          budgetMinutes: input.budgetMinutes ?? null,
          status: 'active',
        })
        .returning()
    ).at(0);
    if (!row) throw new Error('Project insert returned no row');
    return toProject(row);
  }

  /** Partial update; only the fields present in `input` change. */
  async update(
    userId: string,
    projectId: string,
    input: UpdateProjectInput,
  ): Promise<Project | null> {
    const patch: ProjectPatch = { updatedAt: new Date() };
    if (input.name !== undefined) patch.name = input.name;
    if (input.description !== undefined) patch.description = input.description;
    if (input.color !== undefined) patch.color = input.color;
    if (input.budgetMinutes !== undefined) patch.budgetMinutes = input.budgetMinutes;
    if (input.status !== undefined) {
      patch.status = input.status;
      // Keep archivedAt consistent with status, whichever route changes it.
      patch.archivedAt =
        input.status === 'archived' ? sql`coalesce(${projects.archivedAt}, now())` : null;
    }

    const row = (
      await db
        .update(projects)
        .set(patch)
        .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
        .returning()
    ).at(0);
    return row ? toProject(row) : null;
  }

  /** Soft delete. Returns null if missing, not owned, or already archived. */
  async archive(userId: string, projectId: string): Promise<Project | null> {
    const now = new Date();
    const row = (
      await db
        .update(projects)
        .set({ status: 'archived', archivedAt: now, updatedAt: now })
        .where(
          and(
            eq(projects.id, projectId),
            eq(projects.userId, userId),
            ne(projects.status, 'archived'),
          ),
        )
        .returning()
    ).at(0);
    return row ? toProject(row) : null;
  }

  /** Un-archive. Returns null if missing, not owned, or not archived. */
  async restore(userId: string, projectId: string): Promise<Project | null> {
    const row = (
      await db
        .update(projects)
        .set({ status: 'active', archivedAt: null, updatedAt: new Date() })
        .where(
          and(
            eq(projects.id, projectId),
            eq(projects.userId, userId),
            eq(projects.status, 'archived'),
          ),
        )
        .returning()
    ).at(0);
    return row ? toProject(row) : null;
  }
}

/** Row → API contract (`zProject`): Dates become ISO strings. */
function toProject(row: ProjectRow): Project {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    description: row.description,
    status: row.status,
    color: row.color,
    budgetMinutes: row.budgetMinutes,
    googleTaskListId: row.googleTaskListId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    archivedAt: row.archivedAt?.toISOString() ?? null,
  };
}
