import { Injectable } from '@nestjs/common';
import {
  and,
  db,
  eq,
  inArray,
  type MeetingAttendeeSnapshot,
  meetingNotes,
  type MeetingNotesRow,
  projects,
  tasks,
} from '@pm/db';

import type { OpenTask } from './related-tasks';

/** Open tasks considered for "related": more than anyone keeps open, still small to score. */
const OPEN_TASKS_LIMIT = 500;

/** Prep notes, and the open tasks related tasks are picked from. Every query is scoped to one user. */
@Injectable()
export class MeetingPrepRepository {
  async findNotes(
    userId: string,
    calendarId: string,
    eventId: string,
  ): Promise<MeetingNotesRow | null> {
    const rows = await db
      .select()
      .from(meetingNotes)
      .where(
        and(
          eq(meetingNotes.userId, userId),
          eq(meetingNotes.calendarId, calendarId),
          eq(meetingNotes.eventId, eventId),
        ),
      )
      .limit(1);
    return rows.at(0) ?? null;
  }

  /** Notes for several events at once, keyed `calendarId eventId`. */
  async findNotesFor(
    userId: string,
    events: { calendarId: string; eventId: string }[],
  ): Promise<Map<string, MeetingNotesRow>> {
    if (events.length === 0) return new Map();
    const rows = await db
      .select()
      .from(meetingNotes)
      .where(
        and(
          eq(meetingNotes.userId, userId),
          inArray(
            meetingNotes.eventId,
            events.map((e) => e.eventId),
          ),
        ),
      );
    return new Map(rows.map((r) => [notesKey(r.calendarId, r.eventId), r]));
  }

  /** Insert or replace the notes (and their event snapshot); returns the saved row. */
  async upsertNotes(values: {
    userId: string;
    calendarId: string;
    eventId: string;
    eventTitle: string;
    eventStartAt: Date;
    attendees: MeetingAttendeeSnapshot[];
    notes: string;
  }): Promise<MeetingNotesRow> {
    const row = {
      userId: values.userId,
      calendarId: values.calendarId,
      eventId: values.eventId,
      eventTitle: values.eventTitle,
      eventStartAt: values.eventStartAt,
      attendeesSnapshot: values.attendees,
      notes: values.notes,
    };
    const saved = await db
      .insert(meetingNotes)
      .values(row)
      .onConflictDoUpdate({
        target: [meetingNotes.userId, meetingNotes.calendarId, meetingNotes.eventId],
        set: {
          eventTitle: row.eventTitle,
          eventStartAt: row.eventStartAt,
          attendeesSnapshot: row.attendeesSnapshot,
          notes: row.notes,
          updatedAt: new Date(),
        },
      })
      .returning();
    const row0 = saved.at(0);
    if (!row0) throw new Error('Upsert returned no row');
    return row0;
  }

  /** The user's open tasks (to do, in progress, blocked) with their project's name. */
  async openTasks(userId: string): Promise<OpenTask[]> {
    return db
      .select({
        id: tasks.id,
        title: tasks.title,
        status: tasks.status,
        priority: tasks.priority,
        dueAt: tasks.dueAt,
        projectId: tasks.projectId,
        projectName: projects.name,
      })
      .from(tasks)
      .innerJoin(projects, eq(projects.id, tasks.projectId))
      .where(
        and(eq(tasks.userId, userId), inArray(tasks.status, ['todo', 'in_progress', 'blocked'])),
      )
      .limit(OPEN_TASKS_LIMIT);
  }
}

export function notesKey(calendarId: string, eventId: string): string {
  return `${calendarId} ${eventId}`;
}
