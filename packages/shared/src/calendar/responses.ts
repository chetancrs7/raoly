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
  /** Google Meet link, if the event has one. */
  hangoutLink: z.string().nullable(),
  attendees: z.array(zCalendarAttendee),
  recurringEventId: z.string().nullable(),
  /** The task this event blocks time for, when Raoly created it as a time block. */
  taskId: z.string().nullable(),
  syncedAt: zIsoDateTime,
});
export type CalendarEvent = z.infer<typeof zCalendarEvent>;

/**
 * One of the user's Google calendars (Google's calendarList). `calendarId`
 * matches events' `calendarId`. Only `selected` ones (shown in Google) are
 * synced; colours are the user's own choice in Google.
 */
export const zUserCalendar = z.object({
  calendarId: z.string(),
  summary: z.string(),
  description: z.string().nullable(),
  backgroundColor: z.string().nullable(),
  foregroundColor: z.string().nullable(),
  primary: z.boolean(),
  selected: z.boolean(),
});
export type UserCalendar = z.infer<typeof zUserCalendar>;

export const zUserCalendarList = z.array(zUserCalendar);
export type UserCalendarList = z.infer<typeof zUserCalendarList>;

export const zCalendarEventList = z.array(zCalendarEvent);
export type CalendarEventList = z.infer<typeof zCalendarEventList>;

/** POST /calendar/sync. `from`/`to` is the window that was mirrored. */
export const zCalendarSyncResult = z.object({
  /** Calendars synced (the ones shown in Google). */
  calendars: z.number().int().nonnegative(),
  fetched: z.number().int().nonnegative(),
  upserted: z.number().int().nonnegative(),
  deleted: z.number().int().nonnegative(),
  from: zIsoDateTime,
  to: zIsoDateTime,
  /** Calendars Google refused (e.g. a shared calendar you lost access to); the rest still synced. */
  errors: z.array(z.object({ calendarId: z.string(), message: z.string() })),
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

/** POST /tasks/:id/block-time: the event created on the primary calendar. */
export const zBlockTimeResult = z.object({
  taskId: zId,
  googleCalendarEventId: z.string(),
  startAt: zIsoDateTime,
  endAt: zIsoDateTime,
  htmlLink: z.string().nullable(),
});
export type BlockTimeResult = z.infer<typeof zBlockTimeResult>;
