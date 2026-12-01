import { z } from 'zod';

import { zId, zIsoDateTime, zPaginated } from '../common';
import { zTimeEntrySource } from '../enums/time-entry';
import { zTimeEntrySummaryGroup, zTimerMode } from './schemas';

export const zTimeEntry = z.object({
  id: zId,
  userId: zId,
  projectId: zId,
  taskId: zId.nullable(),
  description: z.string().nullable(),
  startedAt: zIsoDateTime,
  endedAt: zIsoDateTime.nullable(),
  durationMinutes: z.number().int().positive(),
  isBillable: z.boolean(),
  isPomodoro: z.boolean(),
  source: zTimeEntrySource,
  createdAt: zIsoDateTime,
  updatedAt: zIsoDateTime,
});
export type TimeEntry = z.infer<typeof zTimeEntry>;

export const zTimeEntryList = zPaginated(zTimeEntry);
export type TimeEntryList = z.infer<typeof zTimeEntryList>;

export const zTimeEntrySummaryBucket = z.object({
  /** projectId | YYYY-MM-DD (UTC) | source */
  key: z.string(),
  /** Project name | the same date | the source */
  label: z.string(),
  totalMinutes: z.number().int().nonnegative(),
  billableMinutes: z.number().int().nonnegative(),
  entryCount: z.number().int().nonnegative(),
});
export type TimeEntrySummaryBucket = z.infer<typeof zTimeEntrySummaryBucket>;

export const zTimeEntrySummary = z.object({
  from: zIsoDateTime,
  to: zIsoDateTime,
  groupBy: zTimeEntrySummaryGroup,
  totalMinutes: z.number().int().nonnegative(),
  billableMinutes: z.number().int().nonnegative(),
  buckets: z.array(zTimeEntrySummaryBucket),
});
export type TimeEntrySummary = z.infer<typeof zTimeEntrySummary>;

/**
 * The running timer, if any. `elapsedSeconds` is computed by the server at
 * response time, so clients tick locally from it rather than from their own
 * clock.
 */
export const zTimerStatus = z.object({
  running: z.boolean(),
  /** What stopping saves the entry as. Null when nothing is running. */
  mode: zTimerMode.nullable(),
  projectId: zId.nullable(),
  taskId: zId.nullable(),
  description: z.string().nullable(),
  startedAt: zIsoDateTime.nullable(),
  elapsedSeconds: z.number().int().nonnegative(),
});
export type TimerStatus = z.infer<typeof zTimerStatus>;

/** POST /timers/start: the running timer, and whether it was already running. */
export const zTimerStartResult = z.object({
  status: zTimerStatus,
  alreadyRunning: z.boolean(),
});
export type TimerStartResult = z.infer<typeof zTimerStartResult>;

/**
 * Pomodoro counts for the focus screen. No endpoint returns this: the web app
 * derives it from the last 30 days of `source: 'pomodoro'` entries.
 */
export const zPomodoroStats = z.object({
  todayCount: z.number().int().nonnegative(),
  weekCount: z.number().int().nonnegative(),
  /** Minutes focused today. */
  todayMinutes: z.number().int().nonnegative(),
  /** Consecutive local days with a pomodoro, ending today (or yesterday). */
  streakDays: z.number().int().nonnegative(),
  lastPomodoroAt: zIsoDateTime.nullable(),
});
export type PomodoroStats = z.infer<typeof zPomodoroStats>;
