import { Injectable, Logger } from '@nestjs/common';
import { auditLog, db } from '@pm/db';
import type { AuditAction, AuditEntity, AuditLogContext } from '@pm/shared';

export interface AuditRecordParams {
  userId: string;
  entity: AuditEntity;
  /** A uuid, or `<taskId>:<dependsOnTaskId>` for a dependency. */
  entityId: string;
  action: AuditAction;
  /** State before the change; null on create. */
  before: object | null;
  /** State after the change; null on delete. */
  after: object | null;
  /** How the row reads, as things are now (it outlives renames and deletes). */
  context: AuditLogContext;
}

/**
 * Writes the audit ledger (`audit_log`). Best-effort by design: the user's
 * change is what matters, so `record` never throws and never waits. A failed
 * write is logged and the mutation that triggered it still succeeds.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  record(params: AuditRecordParams): void {
    db.insert(auditLog)
      .values({
        userId: params.userId,
        entity: params.entity,
        entityId: params.entityId,
        action: params.action,
        before: params.before as Record<string, unknown> | null,
        after: params.after as Record<string, unknown> | null,
        context: params.context,
      })
      .catch((err: unknown) => {
        this.logger.error(
          `Audit write failed (${params.entity} ${params.entityId} ${params.action}): ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      });
  }
}

/** The dependency `entityId`: the link has no lasting id of its own. */
export const dependencyAuditId = (taskId: string, dependsOnTaskId: string) =>
  `${taskId}:${dependsOnTaskId}`;
