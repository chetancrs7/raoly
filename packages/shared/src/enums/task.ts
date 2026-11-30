import { z } from 'zod';

export const TASK_STATUSES = ['todo', 'in_progress', 'blocked', 'done', 'cancelled'] as const;
export const zTaskStatus = z.enum(TASK_STATUSES);
export type TaskStatus = z.infer<typeof zTaskStatus>;

export const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export const zTaskPriority = z.enum(TASK_PRIORITIES);
export type TaskPriority = z.infer<typeof zTaskPriority>;
