import { z } from 'zod';

import { zId } from '../common';
import { zTaskPriority, zTaskStatus } from '../enums/task';

/** Enough of a task to show it in a "Blocked by" / "Blocking" list. */
export const zTaskDepSummary = z.object({
  id: zId,
  title: z.string(),
  status: zTaskStatus,
  priority: zTaskPriority,
  projectId: zId,
});
export type TaskDepSummary = z.infer<typeof zTaskDepSummary>;

/** GET /tasks/:id/dependencies: both directions for one task. */
export const zTaskDependenciesResponse = z.object({
  taskId: zId,
  /** Tasks this one waits for (its blockers), done or not. */
  blockedBy: z.array(zTaskDepSummary),
  /** Tasks waiting for this one. */
  blocking: z.array(zTaskDepSummary),
});
export type TaskDependenciesResponse = z.infer<typeof zTaskDependenciesResponse>;

/** POST /tasks/:id/dependencies: the task `:id` gets blocked by `dependsOnTaskId`. */
export const zAddDependencyInput = z.strictObject({
  dependsOnTaskId: zId,
});
export type AddDependencyInput = z.infer<typeof zAddDependencyInput>;
