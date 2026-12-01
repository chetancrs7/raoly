import { z } from 'zod';

import { zId, zIsoDateTime } from '../common';
import { zTimeEntrySource } from '../enums/time-entry';

const MAX_ENTRY_MINUTES = 24 * 60;

// Fields every create mode shares.
const entryBase = {
  projectId: zId,
  taskId: zId.optional(),
  description: z.string().trim().max(2000).optional(),
  startedAt: zIsoDateTime,
  isBillable: z.boolean().default(true),
};

/**
 * Discriminated by `mode`:
 *  - `manual`: retroactive entry. `durationMinutes` is provided directly.
 *  - `timer`:  active-timer entry. `endedAt` is provided; service computes duration.
 *  - `pomodoro`: same shape as timer but forces `isPomodoro: true` on the server.
 *
 * Prevents invalid states (e.g. manual entry with endedAt but no duration)
 * by construction.
 */
export const zCreateTimeEntryInput = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('manual'),
    ...entryBase,
    durationMinutes: z.number().int().positive().max(MAX_ENTRY_MINUTES),
  }),
  z.object({
    mode: z.literal('timer'),
    ...entryBase,
    endedAt: zIsoDateTime,
  }),
  z.object({
    mode: z.literal('pomodoro'),
    ...entryBase,
    endedAt: zIsoDateTime,
  }),
]);
export type CreateTimeEntryInput = z.infer<typeof zCreateTimeEntryInput>;

/**
 * Partial update. The end of an entry is set either by `endedAt` or by
 * `durationMinutes`, never both; the server keeps start, end and duration
 * consistent (changing only `startedAt` moves the entry, keeping its length).
 */
export const zUpdateTimeEntryInput = z
  .object({
    description: z.string().trim().max(2000).nullable().optional(),
    isBillable: z.boolean().optional(),
    startedAt: zIsoDateTime.optional(),
    endedAt: zIsoDateTime.optional(),
    durationMinutes: z.number().int().positive().max(MAX_ENTRY_MINUTES).optional(),
  })
  .refine((v) => v.endedAt === undefined || v.durationMinutes === undefined, {
    error: 'Send endedAt or durationMinutes, not both',
    path: ['durationMinutes'],
  });
export type UpdateTimeEntryInput = z.infer<typeof zUpdateTimeEntryInput>;

export const zTimeEntryFilter = z.object({
  projectId: zId.optional(),
  taskId: zId.optional(),
  from: zIsoDateTime.optional(),
  to: zIsoDateTime.optional(),
  source: zTimeEntrySource.optional(),
  // Query string: stringbool maps "false" to false (z.coerce.boolean would not).
  billableOnly: z.stringbool().optional(),
});
export type TimeEntryFilter = z.infer<typeof zTimeEntryFilter>;

export const TIME_ENTRY_SUMMARY_GROUPS = ['project', 'day', 'source'] as const;
export const zTimeEntrySummaryGroup = z.enum(TIME_ENTRY_SUMMARY_GROUPS);
export type TimeEntrySummaryGroup = z.infer<typeof zTimeEntrySummaryGroup>;

/**
 * GET /time-entries/summary. Entries count when `from <= startedAt <= to`.
 * `day` buckets are UTC calendar days.
 */
export const zTimeEntrySummaryQuery = z
  .object({
    from: zIsoDateTime,
    to: zIsoDateTime,
    groupBy: zTimeEntrySummaryGroup.default('project'),
  })
  .refine((q) => new Date(q.from) <= new Date(q.to), {
    error: 'Must not be after `to`',
    path: ['from'],
  });
export type TimeEntrySummaryQuery = z.infer<typeof zTimeEntrySummaryQuery>;

/** A running timer saves a `timer` or a `pomodoro` entry when stopped. */
export const TIMER_MODES = ['timer', 'pomodoro'] as const;
export const zTimerMode = z.enum(TIMER_MODES);
export type TimerMode = z.infer<typeof zTimerMode>;

/**
 * POST /timers/start. One running timer per user. `mode` defaults to
 * `timer`, so clients that don't send it behave as before.
 */
export const zStartTimerInput = z.object({
  projectId: zId,
  taskId: zId.optional(),
  description: z.string().trim().max(2000).optional(),
  mode: zTimerMode.default('timer'),
});
export type StartTimerInput = z.infer<typeof zStartTimerInput>;

/**
 * POST /timers/stop. The body is optional; without `endedAt` the timer ends
 * now. `endedAt` must be after the timer started and not in the future
 * (30s of clock-skew grace); otherwise the stop is a `409` and the timer keeps
 * running.
 */
export const zStopTimerInput = z.strictObject({
  endedAt: zIsoDateTime.optional(),
});
export type StopTimerInput = z.infer<typeof zStopTimerInput>;
