import { Injectable } from '@nestjs/common';
import { and, auditLog, count, db, desc, eq, gte, lte, projects, sql } from '@pm/db';
import type { AuditEntity, AuditLogEntry, AuditLogFilter } from '@pm/shared';

type Snapshot = Record<string, unknown> | null;

/**
 * Reads the audit ledger. Every query is scoped to `userId`.
 *
 * Labels (`context`) come from the row's own snapshot, not from the live time
 * entry: a deleted entry no longer exists, but its audit rows still know its
 * project and description. The project name is the one live lookup (a left
 * join, so rows whose project was deleted still come back, with a null name).
 */
@Injectable()
export class AuditLogRepository {
  /** Newest first. `from`/`to` bound `createdAt`, inclusive. */
  async list(
    userId: string,
    filter: AuditLogFilter,
    page: number,
    pageSize: number,
  ): Promise<{ items: AuditLogEntry[]; total: number }> {
    const where = and(
      eq(auditLog.userId, userId),
      filter.entity ? eq(auditLog.entity, filter.entity) : undefined,
      filter.entityId ? eq(auditLog.entityId, filter.entityId) : undefined,
      filter.action ? eq(auditLog.action, filter.action) : undefined,
      filter.from ? gte(auditLog.createdAt, new Date(filter.from)) : undefined,
      filter.to ? lte(auditLog.createdAt, new Date(filter.to)) : undefined,
    );
    // An entry's project never changes, so either snapshot has it. Compared as
    // text: a snapshot is JSON, and a malformed id must not fail the query.
    const snapshotProjectId = sql`coalesce(${auditLog.after} ->> 'projectId', ${auditLog.before} ->> 'projectId')`;

    const [rows, totals] = await Promise.all([
      db
        .select({
          id: auditLog.id,
          entity: auditLog.entity,
          entityId: auditLog.entityId,
          action: auditLog.action,
          before: auditLog.before,
          after: auditLog.after,
          createdAt: auditLog.createdAt,
          projectId: projects.id,
          projectName: projects.name,
        })
        .from(auditLog)
        .leftJoin(
          projects,
          and(eq(projects.userId, userId), sql`${projects.id}::text = ${snapshotProjectId}`),
        )
        .where(where)
        .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db.select({ total: count() }).from(auditLog).where(where),
    ]);

    return {
      items: rows.map((r) => {
        const before = r.before ?? null;
        const after = r.after ?? null;
        // The latest state the row knows: after a create/update, before a delete.
        const latest: Snapshot = after ?? before;
        return {
          id: r.id,
          entity: r.entity as AuditEntity,
          entityId: r.entityId,
          action: r.action,
          before,
          after,
          createdAt: r.createdAt.toISOString(),
          context: {
            projectId: r.projectId ?? stringOrNull(latest?.projectId),
            projectName: r.projectName ?? null,
            description: stringOrNull(latest?.description),
          },
        };
      }),
      total: totals.at(0)?.total ?? 0,
    };
  }
}

function stringOrNull(v: unknown): string | null {
  return typeof v === 'string' && v !== '' ? v : null;
}
