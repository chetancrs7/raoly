import { z } from 'zod';

import { zId, zIsoDateTime } from '../common';
import { zAiProvider } from './schemas';

/** A Drive passage the brief drew on. */
export const zMeetingBriefDoc = z.object({
  fileName: z.string(),
  driveFileId: z.string(),
  webViewLink: z.string().nullable(),
  chunkId: zId,
  snippet: z.string(),
  score: z.number().min(0).max(1),
});
export type MeetingBriefDoc = z.infer<typeof zMeetingBriefDoc>;

/** An open task that looks related (meeting prep's own matching), and why. */
export const zMeetingBriefTask = z.object({
  id: zId,
  title: z.string(),
  status: z.string(),
  priority: z.string(),
  reason: z.string(),
});
export type MeetingBriefTask = z.infer<typeof zMeetingBriefTask>;

/** An AI brief for a meeting: what it's likely about, what to ask, an agenda. */
export const zMeetingBrief = z.object({
  eventId: z.string(),
  calendarId: z.string(),
  eventTitle: z.string(),
  /** The event's start when the brief was made; a different start now means it's out of date. */
  eventStartAt: zIsoDateTime,
  summary: z.string(),
  openQuestions: z.array(z.string()),
  suggestedAgenda: z.array(z.string()),
  relatedDocs: z.array(zMeetingBriefDoc),
  topRelatedTasks: z.array(zMeetingBriefTask),
  /** 0–1: how much real context the model had (docs, tasks, notes) beyond the title. */
  confidence: z.number().min(0).max(1),
  model: z.string(),
  provider: zAiProvider,
  generatedAt: zIsoDateTime,
});
export type MeetingBrief = z.infer<typeof zMeetingBrief>;

/** Kept briefs are reused for a week, unless the meeting moves. */
export const MEETING_BRIEF_TTL_DAYS = 7;

/**
 * GET /meeting-prep/brief: the saved brief, if any. Never generates. `stale`
 * when it's over a week old or the meeting has moved since.
 */
export const zMeetingBriefLookup = z.object({
  brief: zMeetingBrief.nullable(),
  stale: z.boolean(),
});
export type MeetingBriefLookup = z.infer<typeof zMeetingBriefLookup>;

/**
 * POST /meeting-prep/brief: the saved brief if it's still good, else a new
 * one. The event's title, time, attendees and your notes are read from your
 * synced calendar, not sent by the client.
 */
export const zGenerateMeetingBriefInput = z.strictObject({
  calendarId: z.string().min(1).max(1024).default('primary'),
  eventId: z.string().min(1).max(1024),
  /** Make a new one even if the saved one is still good. */
  regenerate: z.boolean().default(false),
});
export type GenerateMeetingBriefInput = z.infer<typeof zGenerateMeetingBriefInput>;
