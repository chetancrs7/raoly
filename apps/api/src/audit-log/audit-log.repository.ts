import { Injectable } from '@nestjs/common';
import { and, auditLog, count, db, desc, eq, gte, lte, projects, sql } from '@pm/db';
import type { AuditEntity, AuditLogContext, AuditLogEntry, AuditLogFilter } from '@pm/shared';

type Snapshot = Record<string, unknown> | null;

/**
 * Reads the audit ledger. Every query is scoped to `userId`.
 *
 * Labels (`context`) are stored on each row when it's written. Rows from
 * before that (time entries only) get theirs from their own snapshot, not
 * the live entry, which may be gone: the description, and the project's
 * name through a left join on the snapshot's projectId (null if the project
 * was deleted too).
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
    // Only rows without a stored context need the project's name. Compared as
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
          context: auditLog.context,
          createdAt: auditLog.createdAt,
          projectName: projects.name,
        })
        .from(auditLog)
        .leftJoin(
          projects,
          and(
            sql`${auditLog.context} is null`,
            eq(projects.userId, userId),
            sql`${projects.id}::text = ${snapshotProjectId}`,
          ),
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
        const entity = r.entity as AuditEntity;
        return {
          id: r.id,
          entity,
          entityId: r.entityId,
          action: r.action,
          before,
          after,
          createdAt: r.createdAt.toISOString(),
          context: r.context ?? legacyContext(entity, r.entityId, before, after, r.projectName),
        };
      }),
      total: totals.at(0)?.total ?? 0,
    };
  }
}

/**
 * Labels for a row written before they were stored: from its snapshot (the
 * latest state it knows: after a create/update, before a delete), never
 * empty.
 */
function legacyContext(
  entity: AuditEntity,
  entityId: string,
  before: Snapshot,
  after: Snapshot,
  projectName: string | null,
): AuditLogContext {
  const latest = after ?? before;
  if (entity === 'time_entry') {
    return {
      primaryLabel: text(latest?.description) ?? projectName ?? 'Time entry',
      secondaryLabel: projectName,
    };
  }
  return {
    primaryLabel:
      text(latest?.title) ?? text(latest?.name) ?? text(latest?.taskTitle) ?? entityId.slice(0, 8),
    secondaryLabel: null,
  };
}

function text(v: unknown): string | null {
  return typeof v === 'string' && v !== '' ? v : null;
}
