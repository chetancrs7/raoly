import { Injectable, Logger } from '@nestjs/common';
import { auditLog, db } from '@pm/db';

export type AuditEntity = 'time_entry' | 'task' | 'project';
export type AuditAction = 'create' | 'update' | 'delete';

/**
 * Writes the audit ledger (`audit_log`). Best-effort by design: the user's
 * change is what matters, so `record` never throws. A failed write is logged
 * and the mutation that triggered it still succeeds.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  async record(params: {
    userId: string;
    entity: AuditEntity;
    entityId: string;
    action: AuditAction;
    /** State before the change; null on create. */
    before: object | null;
    /** State after the change; null on delete. */
    after: object | null;
  }): Promise<void> {
    try {
      await db.insert(auditLog).values({
        userId: params.userId,
        entity: params.entity,
        entityId: params.entityId,
        action: params.action,
        before: params.before as Record<string, unknown> | null,
        after: params.after as Record<string, unknown> | null,
      });
    } catch (err) {
      this.logger.error(
        `Audit write failed (${params.entity} ${params.entityId} ${params.action}): ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }
}
