export const PROJECT_HEALTH_QUEUE = 'project-health';
/** A snapshot for every active project. */
export const SNAPSHOT_ALL_JOB = 'snapshot-all';
/** The job scheduler's id. Upserting the same id replaces, so restarts never add a second. */
export const PROJECT_HEALTH_SCHEDULER_ID = 'project-health-nightly';
/** 03:00 server time: after late-evening time logging, before the morning. */
export const PROJECT_HEALTH_PATTERN = '0 3 * * *';
