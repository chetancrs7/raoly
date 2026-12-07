import { z } from 'zod';

import { zId, zIsoDateTime } from '../common';

/**
 * What a task's timeline records. Payloads, written when it happened:
 * - status_changed / priority_changed: { from, to, fromLabel, toLabel }
 * - due_changed: { from, to } (ISO or null)
 * - title_changed: { from, to }
 * - project_changed: { from, to, fromLabel, toLabel } (project ids and names)
 * - tags_changed: { from, to, added, removed }
 * - dependency_added / dependency_removed: { dependsOnTaskId, dependsOnTitle }
 * - blocked_time: { startAt, endAt, durationMinutes, moved? }
 * - created, description_changed, completed, reopened, unblocked_time: {}
 */
export const TASK_ACTIVITY_KINDS = [
  'created',
  'status_changed',
  'priority_changed',
  'due_changed',
  'title_changed',
  'description_changed',
  'project_changed',
  'tags_changed',
  'completed',
  'reopened',
  'dependency_added',
  'dependency_removed',
  'blocked_time',
  'unblocked_time',
] as const;
export const zTaskActivityKind = z.enum(TASK_ACTIVITY_KINDS);
export type TaskActivityKind = z.infer<typeof zTaskActivityKind>;

export const zTaskActivity = z.object({
  id: zId,
  taskId: zId,
  userId: zId,
  kind: zTaskActivityKind,
  payload: z.record(z.string(), z.unknown()),
  createdAt: zIsoDateTime,
});
export type TaskActivity = z.infer<typeof zTaskActivity>;
