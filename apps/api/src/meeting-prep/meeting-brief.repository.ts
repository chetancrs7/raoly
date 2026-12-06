import { Injectable } from '@nestjs/common';
import { and, db, eq, type MeetingBriefPayload, meetingBriefs } from '@pm/db';

export type MeetingBriefRow = typeof meetingBriefs.$inferSelect;

/** Saved AI briefs, one per (user, calendar, event). */
@Injectable()
export class MeetingBriefRepository {
  async find(userId: string, calendarId: string, eventId: string): Promise<MeetingBriefRow | null> {
    const row = (
      await db
        .select()
        .from(meetingBriefs)
        .where(
          and(
            eq(meetingBriefs.userId, userId),
            eq(meetingBriefs.calendarId, calendarId),
            eq(meetingBriefs.eventId, eventId),
          ),
        )
        .limit(1)
    ).at(0);
    return row ?? null;
  }

  /** Saves a new brief, replacing the event's previous one. */
  async upsert(b: {
    userId: string;
    calendarId: string;
    eventId: string;
    eventTitle: string;
    eventStartAt: Date;
    payload: MeetingBriefPayload;
    model: string;
    provider: 'google' | 'vllm';
  }): Promise<MeetingBriefRow> {
    const row = (
      await db
        .insert(meetingBriefs)
        .values(b)
        .onConflictDoUpdate({
          target: [meetingBriefs.userId, meetingBriefs.calendarId, meetingBriefs.eventId],
          set: {
            eventTitle: b.eventTitle,
            eventStartAt: b.eventStartAt,
            payload: b.payload,
            model: b.model,
            provider: b.provider,
            generatedAt: new Date(),
          },
        })
        .returning()
    ).at(0);
    if (!row) throw new Error('Meeting brief upsert returned no row');
    return row;
  }
}
