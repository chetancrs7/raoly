import { ForbiddenException, Inject, Injectable, Logger } from '@nestjs/common';
import {
  and,
  db,
  eq,
  googleAccounts,
  googleCalendarEvents,
  gt,
  lt,
  type NewGoogleCalendarEventRow,
  notInArray,
  sql,
} from '@pm/db';
import {
  type ApiError,
  type CalendarSyncResult,
  type CalendarSyncStatus,
  GOOGLE_SCOPES,
} from '@pm/shared';
import type Redis from 'ioredis';
import { z } from 'zod';

import { GoogleApiService } from '../google';
import { REDIS_CLIENT } from '../redis';
import { GoogleCalendarClient, type GoogleEvent } from './google-calendar.client';

const DAY_MS = 24 * 60 * 60 * 1000;
/** The default mirrored window: last month for "what did I do", the next three ahead. */
export const SYNC_DAYS_BACK = 30;
export const SYNC_DAYS_AHEAD = 90;
/** Rows per INSERT … ON CONFLICT statement. */
const UPSERT_CHUNK = 500;

export type NotReady = 'not_connected' | 'not_granted';

const zStatus = z.object({ lastSyncedAt: z.string(), from: z.string(), to: z.string() });

function forbidden(message: string): ForbiddenException {
  return new ForbiddenException({ error: { code: 'FORBIDDEN', message } } satisfies ApiError);
}

/**
 * Mirrors the user's primary Google Calendar into `google_calendar_events`:
 * fetch the window from Google, upsert every event, then delete the rows in
 * that window Google no longer has (deleted, cancelled or moved out).
 *
 * Google answering at all (no error) is what makes the delete safe: a
 * failed call throws before anything is deleted, so an outage never wipes
 * the mirror. An empty answer is a real "nothing here".
 *
 * One sync per user at a time. The last successful window is kept in Redis
 * (`calendar-sync:{userId}`) for GET /calendar/status.
 */
@Injectable()
export class CalendarSyncService {
  private readonly logger = new Logger(CalendarSyncService.name);
  private readonly running = new Map<string, Promise<CalendarSyncResult>>();

  constructor(
    private readonly google: GoogleApiService,
    private readonly client: GoogleCalendarClient,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  async notReady(userId: string): Promise<NotReady | null> {
    const scopes = await this.google.grantedScopes(userId);
    if (!scopes) return 'not_connected';
    return scopes.includes(GOOGLE_SCOPES.calendar) ? null : 'not_granted';
  }

  /**
   * Sync [from, to), by default 30 days back to 90 ahead. A sync already
   * running for this user is joined rather than run twice.
   */
  sync(userId: string, window?: { from: string; to: string }): Promise<CalendarSyncResult> {
    const inFlight = this.running.get(userId);
    if (inFlight && !window) return inFlight;
    const run = (inFlight ?? Promise.resolve())
      .catch(() => undefined)
      .then(() => this.run(userId, window));
    this.running.set(userId, run);
    return run.finally(() => {
      if (this.running.get(userId) === run) this.running.delete(userId);
    });
  }

  async status(userId: string): Promise<CalendarSyncStatus> {
    const empty = { lastSyncedAt: null, from: null, to: null };
    if (await this.notReady(userId)) return empty;
    const raw = await this.redis.get(statusKey(userId));
    if (!raw) return empty;
    try {
      const parsed = zStatus.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : empty;
    } catch {
      return empty;
    }
  }

  /** The mirror is gone with the connection (see GoogleConnectionEvents). */
  async forget(userId: string): Promise<void> {
    await db.delete(googleCalendarEvents).where(eq(googleCalendarEvents.userId, userId));
    await this.redis.del(statusKey(userId));
  }

  private async run(
    userId: string,
    window?: { from: string; to: string },
  ): Promise<CalendarSyncResult> {
    const reason = await this.notReady(userId);
    if (reason === 'not_connected') {
      throw forbidden('Google isn’t connected. Connect it in Settings → Integrations.');
    }
    if (reason === 'not_granted') {
      throw forbidden('Calendar access wasn’t granted. Reconnect Google and allow Calendar.');
    }

    const now = Date.now();
    const from = window ? new Date(window.from) : new Date(now - SYNC_DAYS_BACK * DAY_MS);
    const to = window ? new Date(window.to) : new Date(now + SYNC_DAYS_AHEAD * DAY_MS);

    const events = await this.client.listEvents(userId, from, to);
    const syncedAt = new Date();
    const rows = events
      .map((e) => toRow(userId, e, syncedAt))
      .filter((r): r is NewGoogleCalendarEventRow => r !== null);

    for (let i = 0; i < rows.length; i += UPSERT_CHUNK) {
      await db
        .insert(googleCalendarEvents)
        .values(rows.slice(i, i + UPSERT_CHUNK))
        .onConflictDoUpdate({
          target: [googleCalendarEvents.userId, googleCalendarEvents.googleEventId],
          set: {
            summary: sql`excluded.summary`,
            description: sql`excluded.description`,
            location: sql`excluded.location`,
            startsAt: sql`excluded.starts_at`,
            endsAt: sql`excluded.ends_at`,
            isAllDay: sql`excluded.is_all_day`,
            status: sql`excluded.status`,
            htmlLink: sql`excluded.html_link`,
            attendees: sql`excluded.attendees`,
            recurringEventId: sql`excluded.recurring_event_id`,
            syncedAt: sql`excluded.synced_at`,
          },
        });
    }

    // Rows Google would have returned for this window (same overlap rule as
    // timeMin/timeMax) but didn't: deleted, cancelled or moved out of it.
    const kept = rows.map((r) => r.googleEventId);
    const inWindow = and(
      eq(googleCalendarEvents.userId, userId),
      gt(googleCalendarEvents.endsAt, from),
      lt(googleCalendarEvents.startsAt, to),
    );
    const deleted = await db
      .delete(googleCalendarEvents)
      .where(
        kept.length > 0
          ? and(inWindow, notInArray(googleCalendarEvents.googleEventId, kept))
          : inWindow,
      )
      .returning({ id: googleCalendarEvents.id });

    // Only the default window describes "what's mirrored"; a manual range doesn't move it.
    if (!window) {
      await this.redis.set(
        statusKey(userId),
        JSON.stringify({
          lastSyncedAt: syncedAt.toISOString(),
          from: from.toISOString(),
          to: to.toISOString(),
        }),
      );
    }

    const result: CalendarSyncResult = {
      fetched: events.length,
      upserted: rows.length,
      deleted: deleted.length,
      from: from.toISOString(),
      to: to.toISOString(),
    };
    this.logger.log(
      `Calendar sync for ${userId}: ${String(result.fetched)} fetched, ${String(result.upserted)} upserted, ${String(result.deleted)} deleted`,
    );
    return result;
  }
}

function statusKey(userId: string) {
  return `calendar-sync:${userId}`;
}

/** Users whose Google connection includes Calendar (for the 15-minute job). */
export async function usersWithCalendarAccess(): Promise<string[]> {
  const rows = await db
    .select({ userId: googleAccounts.userId, scopes: googleAccounts.scopes })
    .from(googleAccounts);
  return rows.filter((r) => r.scopes.includes(GOOGLE_SCOPES.calendar)).map((r) => r.userId);
}

const STATUSES = new Set(['confirmed', 'tentative', 'cancelled']);

/**
 * A Google event as a row. All-day events carry `date` (YYYY-MM-DD, end
 * exclusive) instead of `dateTime`: those become midnight UTC of the date.
 * Events without an id or start are skipped.
 */
export function toRow(
  userId: string,
  e: GoogleEvent,
  syncedAt: Date,
): NewGoogleCalendarEventRow | null {
  if (!e.id) return null;
  const isAllDay = Boolean(e.start?.date && !e.start.dateTime);
  const start = isAllDay ? `${e.start?.date ?? ''}T00:00:00.000Z` : e.start?.dateTime;
  const endRaw = e.end?.dateTime ?? (e.end?.date ? `${e.end.date}T00:00:00.000Z` : null);
  if (!start) return null;
  const startsAt = new Date(start);
  if (Number.isNaN(startsAt.getTime())) return null;
  const parsedEnd = endRaw ? new Date(endRaw) : null;
  // No (or a bad) end: a zero-length timed event, or a one-day all-day one.
  const endsAt =
    parsedEnd && !Number.isNaN(parsedEnd.getTime()) && parsedEnd >= startsAt
      ? parsedEnd
      : new Date(startsAt.getTime() + (isAllDay ? DAY_MS : 0));

  return {
    userId,
    googleEventId: e.id,
    calendarId: 'primary',
    summary: e.summary?.trim() || '(no title)',
    description: e.description ?? null,
    location: e.location ?? null,
    startsAt,
    endsAt,
    isAllDay,
    status: (STATUSES.has(e.status ?? '') ? e.status : 'confirmed') as
      'confirmed' | 'tentative' | 'cancelled',
    htmlLink: e.htmlLink ?? null,
    attendees: (e.attendees ?? [])
      .filter((a) => a.email)
      .map((a) => ({
        email: a.email ?? '',
        displayName: a.displayName ?? null,
        responseStatus: a.responseStatus ?? 'needsAction',
      })),
    recurringEventId: e.recurringEventId ?? null,
    syncedAt,
  };
}
