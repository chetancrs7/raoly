export const CALENDAR_SYNC_QUEUE = 'google-calendar-sync';

/** Sync every connected user's calendar: the 15-minute schedule. */
export const SYNC_ALL_CALENDARS_JOB = 'sync-all-users';
/** The job scheduler's id. Upserting the same id replaces, so restarts never add a second. */
export const SYNC_CALENDARS_SCHEDULER_ID = 'google-calendar-sync-every-15-min';
export const SYNC_CALENDARS_PATTERN = '*/15 * * * *';
