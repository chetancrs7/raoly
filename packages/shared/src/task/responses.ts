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
  googleTaskId: z.string().nullable(),
  createdAt: zIsoDateTime,
  updatedAt: zIsoDateTime,
});
export type Task = z.infer<typeof zTask>;

export const zTaskList = zPaginated(zTask);
export type TaskList = z.infer<typeof zTaskList>;
