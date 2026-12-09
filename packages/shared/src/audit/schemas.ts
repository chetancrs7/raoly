import { z } from 'zod';

import { zIsoDateTime } from '../common';

/** What the audit log records changes to. */
export const AUDIT_ENTITIES = ['time_entry', 'task', 'task_dependency', 'project'] as const;
export const zAuditEntity = z.enum(AUDIT_ENTITIES);
export type AuditEntity = z.infer<typeof zAuditEntity>;

/**
 * How it changed. `block` / `unblock` are a task's time block being set
 * (or moved) and removed; archive and restore are `update`s of a project.
 */
export const AUDIT_ACTIONS = ['create', 'update', 'delete', 'block', 'unblock'] as const;
export const zAuditAction = z.enum(AUDIT_ACTIONS);
export type AuditAction = z.infer<typeof zAuditAction>;

/**
 * Which entity a row is about: a uuid, or for a dependency
 * `<taskId>:<dependsOnTaskId>` (the link itself has no lasting id).
 */
export const zAuditEntityId = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?$/i,
    'A uuid, or <taskId>:<dependsOnTaskId>',
  );

/** GET /audit-log filters. `from`/`to` bound `createdAt`, inclusive. */
export const zAuditLogFilter = z.object({
  entity: zAuditEntity.optional(),
  entityId: zAuditEntityId.optional(),
  action: zAuditAction.optional(),
  from: zIsoDateTime.optional(),
  to: zIsoDateTime.optional(),
});
export type AuditLogFilter = z.infer<typeof zAuditLogFilter>;

/** GET /audit-log/export.csv: the list's filters, without paging. */
export const zAuditLogExportQuery = zAuditLogFilter.omit({ entityId: true });
export type AuditLogExportQuery = z.infer<typeof zAuditLogExportQuery>;

/** The most rows one export returns; narrow the dates for more. */
export const AUDIT_EXPORT_MAX_ROWS = 10_000;
