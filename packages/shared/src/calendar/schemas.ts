import { z } from 'zod';

import { zIsoDateTime } from '../common';

const DAY_MS = 24 * 60 * 60 * 1000;
/** A month grid plus padding fits easily; more would be a bulk export. */
export const MAX_CALENDAR_RANGE_DAYS = 100;
/** The most a manual sync may mirror at once. */
export const MAX_CALENDAR_SYNC_DAYS = 400;

const ordered = (max: number) => (v: { from?: string; to?: string }) =>
  !v.from ||
  !v.to ||
  (new Date(v.from) < new Date(v.to) && Date.parse(v.to) - Date.parse(v.from) <= max * DAY_MS);

/** GET /calendar/events: events overlapping [from, to), from one calendar or all. */
export const zCalendarRange = z
  .object({
    from: zIsoDateTime,
    to: zIsoDateTime,
    /** A calendar's id (from GET /calendar/calendars); omit for every calendar. */
    calendarId: z.string().min(1).max(500).optional(),
  })
  .refine(ordered(MAX_CALENDAR_RANGE_DAYS), {
    error: `\`to\` must be after \`from\`, at most ${String(MAX_CALENDAR_RANGE_DAYS)} days later`,
    path: ['to'],
  });
export type CalendarRange = z.infer<typeof zCalendarRange>;

/** POST /calendar/sync. Without a range, the default window (30 days back, 90 ahead). */
export const zSyncCalendarInput = z
  .strictObject({ from: zIsoDateTime.optional(), to: zIsoDateTime.optional() })
  .refine((v) => (v.from === undefined) === (v.to === undefined), {
    error: 'Send both `from` and `to`, or neither',
    path: ['to'],
  })
  .refine(ordered(MAX_CALENDAR_SYNC_DAYS), {
    error: `\`to\` must be after \`from\`, at most ${String(MAX_CALENDAR_SYNC_DAYS)} days later`,
    path: ['to'],
  });
export type SyncCalendarInput = z.infer<typeof zSyncCalendarInput>;
