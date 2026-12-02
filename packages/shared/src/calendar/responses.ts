import { z } from 'zod';

import { zId, zIsoDateTime } from '../common';

export const zCalendarAttendee = z.object({
  email: z.string(),
  displayName: z.string().nullable(),
  responseStatus: z.string(),
});
export type CalendarAttendee = z.infer<typeof zCalendarAttendee>;

export const CALENDAR_EVENT_STATUSES = ['confirmed', 'tentative', 'cancelled'] as const;

/**
 * A synced Google Calendar event (one instance of a recurring one).
 * All-day events: `startsAt`/`endsAt` are midnight UTC of the first day and
 * of the day after the last (exclusive). They name calendar days, so read
 * their dates in UTC (`startsAt.slice(0, 10)`), not in local time.
 */
export const zCalendarEvent = z.object({
  id: zId,
  googleEventId: z.string(),
  calendarId: z.string(),
  summary: z.string(),
  description: z.string().nullable(),
  location: z.string().nullable(),
  startsAt: zIsoDateTime,
  endsAt: zIsoDateTime,
  isAllDay: z.boolean(),
  status: z.enum(CALENDAR_EVENT_STATUSES),
  htmlLink: z.string().nullable(),
  attendees: z.array(zCalendarAttendee),
  recurringEventId: z.string().nullable(),
  syncedAt: zIsoDateTime,
});
export type CalendarEvent = z.infer<typeof zCalendarEvent>;

export const zCalendarEventList = z.array(zCalendarEvent);
export type CalendarEventList = z.infer<typeof zCalendarEventList>;

/** POST /calendar/sync. `from`/`to` is the window that was mirrored. */
export const zCalendarSyncResult = z.object({
  fetched: z.number().int().nonnegative(),
  upserted: z.number().int().nonnegative(),
  deleted: z.number().int().nonnegative(),
  from: zIsoDateTime,
  to: zIsoDateTime,
});
export type CalendarSyncResult = z.infer<typeof zCalendarSyncResult>;

/**
 * GET /calendar/status: the last successful sync and its window, or nulls
 * if there hasn't been one. Events outside the window aren't mirrored.
 */
export const zCalendarSyncStatus = z.object({
  lastSyncedAt: zIsoDateTime.nullable(),
  from: zIsoDateTime.nullable(),
  to: zIsoDateTime.nullable(),
});
export type CalendarSyncStatus = z.infer<typeof zCalendarSyncStatus>;
