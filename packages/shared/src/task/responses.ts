import { z } from 'zod';

import { zId, zIsoDateTime, zPaginated } from '../common';
import { zTaskPriority, zTaskStatus } from '../enums/task';

// `description_embedding` is deliberately not part of the contract: it is an
// internal column reserved for future AI use and is never sent over the wire.
// If it ever needs exposing, give that endpoint its own response schema.
export const zTask = z.object({
  id: zId,
  projectId: zId,
  userId: zId,
  parentTaskId: zId.nullable(),
  title: z.string(),
  description: z.string().nullable(),
  status: zTaskStatus,
  priority: zTaskPriority,
  estimatedMinutes: z.number().int().nullable(),
  dueAt: zIsoDateTime.nullable(),
  completedAt: zIsoDateTime.nullable(),
  isRecurring: z.boolean(),
  recurrenceRule: z.string().nullable(),
  tags: z.array(z.string()).nullable(),
  /** Manual order within its project and status (board drag); 0 = not manually ordered. */
  position: z.number().int().nonnegative(),
  /**
   * How many of its blockers are still open (not done or cancelled). Computed;
   * independent of `status: 'blocked'`, which is set by hand.
   */
  blockedByCount: z.number().int().nonnegative(),
  googleTaskId: z.string().nullable(),
  /** The time block's Google Calendar event, if the task has one. */
  googleCalendarEventId: z.string().nullable(),
  timeBlockStartsAt: zIsoDateTime.nullable(),
  timeBlockEndsAt: zIsoDateTime.nullable(),
  createdAt: zIsoDateTime,
  updatedAt: zIsoDateTime,
});
export type Task = z.infer<typeof zTask>;

/** POST /tasks/:id/sync-google. */
export const zSyncTaskResult = z.object({
  taskId: zId,
  googleTaskId: z.string(),
  /** created: new in Google (first push, or re-created after it was deleted there). */
  action: z.enum(['created', 'updated']),
});
export type SyncTaskResult = z.infer<typeof zSyncTaskResult>;

/** POST /tasks/sync-google-all. One failing task never stops the rest. */
export const zSyncAllResult = z.object({
  total: z.number().int().nonnegative(),
  created: z.number().int().nonnegative(),
  updated: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  errors: z.array(z.object({ taskId: zId, message: z.string() })),
});
export type SyncAllResult = z.infer<typeof zSyncAllResult>;

export const zTaskList = zPaginated(zTask);
export type TaskList = z.infer<typeof zTaskList>;

// GET /tasks/tree: a project's top-level tasks, each with its subtasks.
// Nesting stops at two levels (task → subtask), so subtasks have no children.
export const zTaskTreeNode = zTask.extend({ subtasks: z.array(zTask) });
export type TaskTreeNode = z.infer<typeof zTaskTreeNode>;

export const zTaskTree = z.array(zTaskTreeNode);
export type TaskTree = z.infer<typeof zTaskTree>;
