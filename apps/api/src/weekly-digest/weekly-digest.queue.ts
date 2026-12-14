export const WEEKLY_DIGEST_QUEUE = 'weekly-digest';

/** Check every user once an hour; each gets theirs at their own day and hour, in their zone. */
export const SEND_DUE_DIGESTS_JOB = 'send-due-digests';
/** The job scheduler's id. Upserting the same id replaces, so restarts never add a second. */
export const WEEKLY_DIGEST_SCHEDULER_ID = 'weekly-digest-hourly';
export const WEEKLY_DIGEST_PATTERN = '0 * * * *';
