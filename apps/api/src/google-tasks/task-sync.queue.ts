export const TASK_SYNC_QUEUE = 'google-tasks-sync';

/** Push one task, queued when it's saved. */
export const SYNC_TASK_JOB = 'sync-task';
/** Push every connected user's tasks: the 30-minute safety net. */
export const SYNC_ALL_USERS_JOB = 'sync-all-users';
/** The job scheduler's id. Upserting the same id replaces, so restarts never add a second. */
export const SYNC_ALL_SCHEDULER_ID = 'google-tasks-sync-every-30-min';
export const SYNC_ALL_PATTERN = '*/30 * * * *';

export interface SyncTaskJobData {
  userId: string;
  taskId: string;
}
