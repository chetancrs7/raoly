import { z } from 'zod';

import { zId, zIsoDateTime } from '../common';
import { zTaskPriority, zTaskStatus } from '../enums/task';

// Fields shared by create and update, with no defaults. Defaults live on the
// create schema only: in Zod 4, `.partial()` keeps `.default()`, so an update
// schema derived from create would silently reset status/priority on PATCH.
const taskFields = z.object({
  projectId: zId,
  parentTaskId: zId.optional(),
  title: z.string().trim().min(1).max(300),
  description: z.string().trim().max(5000).optional(),
  status: zTaskStatus,
  priority: zTaskPriority,
  estimatedMinutes: z.number().int().positive().max(10_000).optional(),
  dueAt: zIsoDateTime.optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
});

export const zCreateTaskInput = taskFields.extend({
  status: zTaskStatus.default('todo'),
  priority: zTaskPriority.default('medium'),
});
export type CreateTaskInput = z.infer<typeof zCreateTaskInput>;

export const zUpdateTaskInput = taskFields
  .omit({ projectId: true, parentTaskId: true })
  .partial()
  .extend({
    completedAt: zIsoDateTime.nullable().optional(),
  });
export type UpdateTaskInput = z.infer<typeof zUpdateTaskInput>;

export const zTaskFilter = z.object({
  projectId: zId.optional(),
  parentTaskId: zId.optional(),
  status: zTaskStatus.optional(),
  priority: zTaskPriority.optional(),
  tags: z.array(z.string()).optional(),
  dueBefore: zIsoDateTime.optional(),
  dueAfter: zIsoDateTime.optional(),
  // Query strings: stringbool maps "false"/"0"/"no" to false, whereas
  // z.coerce.boolean would turn the string "false" into true.
  overdueOnly: z.stringbool().optional(),
  // Only tasks without a due date.
  noDueDate: z.stringbool().optional(),
  // Only top-level tasks (no parent).
  rootOnly: z.stringbool().optional(),
  search: z.string().trim().min(1).max(100).optional(),
});
export type TaskFilter = z.infer<typeof zTaskFilter>;

/**
 * POST /tasks/reorder: one board column of one project, top to bottom, after
 * a drag. Tasks from another column take this status. Tasks of that column
 * not listed (filtered out, subtasks) keep their place among the listed ones.
 */
export const zReorderTasksInput = z.object({
  projectId: zId,
  status: zTaskStatus,
  orderedIds: z
    .array(zId)
    .min(1)
    .max(500)
    .refine((ids) => new Set(ids).size === ids.length, 'Each task once'),
});
export type ReorderTasksInput = z.infer<typeof zReorderTasksInput>;

export const zReorderTasksResult = z.object({
  /** Tasks that were yours, in this project, and so moved. */
  updated: z.number().int().nonnegative(),
});
export type ReorderTasksResult = z.infer<typeof zReorderTasksResult>;
