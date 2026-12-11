import { completeTask, createTaskComment, createTimeEntry } from '@pm/api-client';

import type { QueuedPayload } from './offline-queue';

/**
 * Sends one action through the generated API client, the same request the
 * online path makes (session cookie, time-zone header). Rejects with
 * ApiClientError for an error response, or a TypeError when the server
 * can't be reached.
 */
export function sendQueuedAction(action: QueuedPayload): Promise<unknown> {
  switch (action.kind) {
    case 'log-time':
      return createTimeEntry(action.payload);
    case 'complete-task':
      return completeTask(action.payload.taskId);
    case 'add-comment':
      return createTaskComment(action.payload.taskId, action.payload.data);
  }
}
