import { z } from 'zod';

import { zId, zIsoDateTime } from '../common';

/**
 * Entities the audit log can be filtered by. Only time entries write audit
 * rows today; projects and tasks join this list when their services do.
 */
export const AUDIT_ENTITIES = ['time_entry'] as const;
export const zAuditEntity = z.enum(AUDIT_ENTITIES);
export type AuditEntity = z.infer<typeof zAuditEntity>;

export const AUDIT_ACTIONS = ['create', 'update', 'delete'] as const;
export const zAuditAction = z.enum(AUDIT_ACTIONS);
export type AuditAction = z.infer<typeof zAuditAction>;

/** GET /audit-log filters. `from`/`to` bound `createdAt`, inclusive. */
export const zAuditLogFilter = z.object({
  entity: zAuditEntity.optional(),
  entityId: zId.optional(),
  action: zAuditAction.optional(),
  from: zIsoDateTime.optional(),
  to: zIsoDateTime.optional(),
});
export type AuditLogFilter = z.infer<typeof zAuditLogFilter>;
