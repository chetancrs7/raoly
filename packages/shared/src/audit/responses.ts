import { z } from 'zod';

import { zId, zIsoDateTime, zPaginated } from '../common';
import { zAuditAction, zAuditEntity, zAuditEntityId } from './schemas';

/**
 * How a row reads, whatever the entity: the thing changed ("Fix mobile
 * nav", "Personal Website", a time entry's description) and, where it
 * helps, more ("Client portal" for a task's project, "blocked by Draft
 * docs" for a dependency). Stored when the row is written, so it reads the
 * same after the thing is renamed or deleted.
 */
export const zAuditLogContext = z.object({
  primaryLabel: z.string(),
  secondaryLabel: z.string().nullable(),
});
export type AuditLogContext = z.infer<typeof zAuditLogContext>;

/**
 * An audit row as the client sees it. `before`/`after` are the entity as it
 * was before and after the change (null on create and on delete
 * respectively); the client diffs them key by key. Rows from before labels
 * were stored get theirs from their own snapshot.
 */
export const zAuditLogEntry = z.object({
  id: zId,
  entity: zAuditEntity,
  entityId: zAuditEntityId,
  action: zAuditAction,
  before: z.record(z.string(), z.unknown()).nullable(),
  after: z.record(z.string(), z.unknown()).nullable(),
  createdAt: zIsoDateTime,
  context: zAuditLogContext,
});
export type AuditLogEntry = z.infer<typeof zAuditLogEntry>;

export const zAuditLogPage = zPaginated(zAuditLogEntry);
export type AuditLogPage = z.infer<typeof zAuditLogPage>;
