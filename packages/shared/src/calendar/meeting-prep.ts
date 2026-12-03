import { z } from 'zod';

import { zId, zIsoDateTime } from '../common';
import { zTaskPriority, zTaskStatus } from '../enums/task';

/** Prep notes are plain text, up to this many characters. */
export const MEETING_NOTES_MAX = 20_000;
/** The dashboard card looks this far ahead. */
export const UPCOMING_MEETINGS_HOURS = 24;
/** At most this many related tasks per meeting. */
export const RELATED_TASKS_LIMIT = 5;

export const zMeetingAttendee = z.object({
  email: z.string(),
  displayName: z.string().nullable(),
});
export type MeetingAttendee = z.infer<typeof zMeetingAttendee>;

/**
 * GET /meeting-prep. `eventId` is Google's event id (a calendar event's
 * `googleEventId`), `calendarId` its calendar; `primary` means your primary
 * calendar.
 */
export const zMeetingPrepQuery = z.strictObject({
  eventId: z.string().min(1).max(1024),
  calendarId: z.string().min(1).max(1024).default('primary'),
});
export type MeetingPrepQuery = z.infer<typeof zMeetingPrepQuery>;

export const RELATED_TASK_REASONS = ['same-project', 'recent-activity', 'keyword-match'] as const;

/** An open task that looks related to a meeting, and why. */
export const zRelatedTask = z.object({
  id: zId,
  title: z.string(),
  status: zTaskStatus,
  priority: zTaskPriority,
  projectId: zId,
  projectName: z.string(),
  /**
   * `same-project`: the event's title names the task's project.
   * `keyword-match`: they share a significant word.
   * (`recent-activity` is reserved for later.)
   */
  reason: z.enum(RELATED_TASK_REASONS),
});
export type RelatedTask = z.infer<typeof zRelatedTask>;

/**
 * A meeting's prep: the event as last synced (or as it was when the notes
 * were saved, if it's no longer in the calendar), your notes, and related
 * open tasks.
 */
export const zMeetingPrep = z.object({
  eventId: z.string(),
  calendarId: z.string(),
  eventTitle: z.string(),
  eventStartAt: zIsoDateTime,
  attendees: z.array(zMeetingAttendee),
  /** Empty until you save some. */
  notes: z.string(),
  notesUpdatedAt: zIsoDateTime.nullable(),
  relatedTasks: z.array(zRelatedTask),
});
export type MeetingPrep = z.infer<typeof zMeetingPrep>;

/**
 * POST /meeting-prep/notes (an upsert; empty notes are allowed). The title,
 * start and attendees are kept with the notes; the synced event's own values
 * win when Raoly has it.
 */
export const zUpsertMeetingNotesInput = z.strictObject({
  calendarId: z.string().min(1).max(1024).default('primary'),
  eventId: z.string().min(1).max(1024),
  eventTitle: z.string().trim().min(1).max(1024),
  eventStartAt: zIsoDateTime,
  attendees: z.array(zMeetingAttendee).max(500).default([]),
  notes: z.string().max(MEETING_NOTES_MAX, 'At most 20,000 characters'),
});
export type UpsertMeetingNotesInput = z.infer<typeof zUpsertMeetingNotesInput>;

/** A meeting in the next 24 hours, for the dashboard's "Prepare for". */
export const zUpcomingMeeting = z.object({
  eventId: z.string(),
  calendarId: z.string(),
  eventTitle: z.string(),
  eventStartAt: zIsoDateTime,
  eventEndAt: zIsoDateTime,
  attendeeCount: z.number().int().nonnegative(),
  hasNotes: z.boolean(),
  relatedTaskCount: z.number().int().nonnegative(),
});
export type UpcomingMeeting = z.infer<typeof zUpcomingMeeting>;

export const zUpcomingMeetingsResponse = z.object({
  meetings: z.array(zUpcomingMeeting),
});
export type UpcomingMeetingsResponse = z.infer<typeof zUpcomingMeetingsResponse>;
