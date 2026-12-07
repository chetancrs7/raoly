import { z } from 'zod';

import { zId } from '../common';
import { zTaskPriority } from '../enums/task';

/** At most a page of tasks per call: the UI never selects more. */
export const BULK_TASKS_MAX = 100;

const zIds = z
  .array(zId)
  .min(1, 'Select at least one task')
  .max(BULK_TASKS_MAX, `Max ${String(BULK_TASKS_MAX)} tasks per operation`)
  .refine((ids) => new Set(ids).size === ids.length, 'Each task once');

/**
 * POST /tasks/bulk: one operation on up to 100 tasks. Each op has its own
 * shape (and nothing else: unknown keys are a 400), so `{ op: 'delete',
 * projectId }` can't be sent.
 */
export const zBulkTaskInput = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('complete'), ids: zIds }),
  z.strictObject({ op: z.literal('reopen'), ids: zIds }),
  z.strictObject({ op: z.literal('delete'), ids: zIds }),
  z.strictObject({ op: z.literal('move'), ids: zIds, projectId: zId }),
  z.strictObject({ op: z.literal('set-priority'), ids: zIds, priority: zTaskPriority }),
  z.strictObject({
    op: z.literal('add-tags'),
    ids: zIds,
    tags: z.array(z.string().trim().min(1).max(40)).min(1).max(10),
  }),
]);
export type BulkTaskInput = z.infer<typeof zBulkTaskInput>;
export type BulkTaskOp = BulkTaskInput['op'];

export const zBulkTaskResult = z.object({
  op: z.enum(['complete', 'reopen', 'delete', 'move', 'set-priority', 'add-tags']),
  /** Tasks now in the asked-for state, including ones that already were. */
  succeeded: z.array(zId),
  /** Tasks left as they were, each with why. */
  failed: z.array(z.object({ id: zId, message: z.string() })),
  /** How many ids were sent. */
  total: z.number().int().nonnegative(),
});
export type BulkTaskResult = z.infer<typeof zBulkTaskResult>;
