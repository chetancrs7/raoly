import { z } from 'zod';

import { zId, zIsoDateTime } from '../common';

export const TASK_COMMENT_MAX = 10_000;

export const zTaskComment = z.object({
  id: zId,
  taskId: zId,
  userId: zId,
  /** Markdown-lite: **bold**, *italic*, `code`, [text](https://…), - and 1. lists. */
  body: z.string(),
  createdAt: zIsoDateTime,
  /** Equal to `createdAt` until the comment is edited. */
  updatedAt: zIsoDateTime,
});
export type TaskComment = z.infer<typeof zTaskComment>;

const zBody = z
  .string()
  .trim()
  .min(1, 'Comment cannot be empty')
  .max(TASK_COMMENT_MAX, 'Too long (10,000 characters at most)');

export const zCreateTaskCommentInput = z.strictObject({ body: zBody });
export type CreateTaskCommentInput = z.infer<typeof zCreateTaskCommentInput>;

export const zUpdateTaskCommentInput = z.strictObject({ body: zBody });
export type UpdateTaskCommentInput = z.infer<typeof zUpdateTaskCommentInput>;
