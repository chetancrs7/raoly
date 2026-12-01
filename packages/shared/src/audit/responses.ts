import { z } from 'zod';

import { zId, zIsoDateTime, zPaginated } from '../common';
import { zAuditAction, zAuditEntity } from './schemas';

/**
 * An audit row as the client sees it. `before`/`after` are the entity as it
 * was before and after the change (null on create and on delete
 * respectively); the client diffs them key by key.
 *
 * `context` is added by the API so the UI can label a row without more
 * requests. It comes from the row's own snapshot, so it survives the entry
 * being deleted: `projectName` is null only when the project itself is gone.
 */
export const zAuditLogEntry = z.object({
  id: zId,
  entity: zAuditEntity,
  entityId: zId,
  action: zAuditAction,
  before: z.record(z.string(), z.unknown()).nullable(),
  after: z.record(z.string(), z.unknown()).nullable(),
  createdAt: zIsoDateTime,
  context: z.object({
    projectId: zId.nullable(),
    projectName: z.string().nullable(),
    description: z.string().nullable(),
  }),
});
export type AuditLogEntry = z.infer<typeof zAuditLogEntry>;

export const zAuditLogPage = zPaginated(zAuditLogEntry);
export type AuditLogPage = z.infer<typeof zAuditLogPage>;
