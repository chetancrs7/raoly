import { ForbiddenException, Inject, Injectable, Logger } from '@nestjs/common';
import {
  and,
  count,
  db,
  eq,
  googleAccounts,
  googleCalendarEvents,
  googleCalendars,
  gt,
  lt,
  type NewGoogleCalendarEventRow,
  type NewGoogleCalendarRow,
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
import { googleErrorMessage } from '../google/google-errors';
import { REDIS_CLIENT } from '../redis';
import {
  GoogleCalendarClient,
  type GoogleCalendarListEntry,
  type GoogleEvent,
  listCalendars,
  listEvents,
} from './google-calendar.client';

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
 * Mirrors the user's Google calendars into `google_calendars` and
 * `google_calendar_events`:
 * 1. The calendar list (hidden ones left out), stored with Google's colours.
 *    Calendars gone from the list go, with their events.
 * 2. For each calendar shown in Google ("selected"): fetch the window, upsert
 *    every event, then delete that calendar's rows in the window Google no
 *    longer has (deleted, cancelled or moved out). Events of calendars no
 *    longer shown are dropped.
 *
 * Google answering at all (no error) is what makes a delete safe: a failed
 * call throws before anything is deleted, so an outage never wipes the
 * mirror. A calendar that fails (say, a shared one you lost access to) is
 * reported and left as it was; the others still sync.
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
    // No calendars stored: never synced (or last synced before calendars were kept).
    const stored = await db
      .select({ n: count() })
      .from(googleCalendars)
      .where(eq(googleCalendars.userId, userId));
    if ((stored.at(0)?.n ?? 0) === 0) return empty;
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
    await db.delete(googleCalendars).where(eq(googleCalendars.userId, userId));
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
    const api = await this.client.forUser(userId);
    const syncedAt = new Date();

    // 1. The calendar list. If this fails, nothing is touched.
    const listed = (await listCalendars(api))
      .map((c) => toCalendarRow(userId, c, syncedAt))
      .filter((c): c is NewGoogleCalendarRow => c !== null);
    await upsertCalendars(userId, listed);

    // Events only for calendars shown in Google; the rest are dropped.
    const shown = listed.filter((c) => c.selected);
    const shownIds = shown.map((c) => c.calendarId);
    const dropped = await db
      .delete(googleCalendarEvents)
      .where(
        shownIds.length > 0
          ? and(
              eq(googleCalendarEvents.userId, userId),
              notInArray(googleCalendarEvents.calendarId, shownIds),
            )
          : eq(googleCalendarEvents.userId, userId),
      )
      .returning({ id: googleCalendarEvents.id });

    // 2. Each shown calendar on its own: one failing doesn't stop the others.
    let fetched = 0;
    let upserted = 0;
    let deleted = dropped.length;
    const errors: CalendarSyncResult['errors'] = [];
    for (const cal of shown) {
      try {
        const events = await listEvents(api, cal.calendarId, from, to);
        fetched += events.length;
        const rows = events
          .map((e) => toRow(userId, cal.calendarId, e, syncedAt))
          .filter((r): r is NewGoogleCalendarEventRow => r !== null);
        await upsertEvents(rows);
        upserted += rows.length;
        deleted += await deleteStale(userId, cal.calendarId, from, to, rows);
      } catch (err) {
        if (err instanceof ForbiddenException) throw err; // the whole grant is gone
        errors.push({ calendarId: cal.calendarId, message: googleErrorMessage(err) });
        this.logger.warn(
          `Calendar ${cal.calendarId} failed for ${userId}: ${googleErrorMessage(err)}`,
        );
      }
    }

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
      calendars: shown.length,
      fetched,
      upserted,
      deleted,
      from: from.toISOString(),
      to: to.toISOString(),
      errors,
    };
    this.logger.log(
      `Calendar sync for ${userId}: ${String(result.calendars)} calendars, ${String(fetched)} fetched, ${String(upserted)} upserted, ${String(deleted)} deleted, ${String(errors.length)} failed`,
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

/**
 * Store the listed calendars and drop the ones no longer listed. Their
 * events go with the "not shown" cleanup that follows in `run`.
 */
async function upsertCalendars(userId: string, listed: NewGoogleCalendarRow[]): Promise<void> {
  if (listed.length > 0) {
    await db
      .insert(googleCalendars)
      .values(listed)
      .onConflictDoUpdate({
        target: [googleCalendars.userId, googleCalendars.calendarId],
        set: {
          summary: sql`excluded.summary`,
          description: sql`excluded.description`,
          backgroundColor: sql`excluded.background_color`,
          foregroundColor: sql`excluded.foreground_color`,
          isPrimary: sql`excluded.is_primary`,
          selected: sql`excluded.selected`,
          syncedAt: sql`excluded.synced_at`,
        },
      });
  }
  const ids = listed.map((c) => c.calendarId);
  await db
    .delete(googleCalendars)
    .where(
      ids.length > 0
        ? and(eq(googleCalendars.userId, userId), notInArray(googleCalendars.calendarId, ids))
        : eq(googleCalendars.userId, userId),
    );
}

export async function upsertEvents(rows: NewGoogleCalendarEventRow[]): Promise<void> {
  for (let i = 0; i < rows.length; i += UPSERT_CHUNK) {
    await db
      .insert(googleCalendarEvents)
      .values(rows.slice(i, i + UPSERT_CHUNK))
      .onConflictDoUpdate({
        target: [
          googleCalendarEvents.userId,
          googleCalendarEvents.calendarId,
          googleCalendarEvents.googleEventId,
        ],
        set: {
          summary: sql`excluded.summary`,
          description: sql`excluded.description`,
          location: sql`excluded.location`,
          startsAt: sql`excluded.starts_at`,
          endsAt: sql`excluded.ends_at`,
          isAllDay: sql`excluded.is_all_day`,
          status: sql`excluded.status`,
          htmlLink: sql`excluded.html_link`,
          hangoutLink: sql`excluded.hangout_link`,
          attendees: sql`excluded.attendees`,
          recurringEventId: sql`excluded.recurring_event_id`,
          taskId: sql`excluded.task_id`,
          syncedAt: sql`excluded.synced_at`,
        },
      });
  }
}

/**
 * One calendar's rows Google would have returned for this window (same
 * overlap rule as timeMin/timeMax) but didn't: deleted, cancelled or moved
 * out of it.
 */
async function deleteStale(
  userId: string,
  calendarId: string,
  from: Date,
  to: Date,
  kept: NewGoogleCalendarEventRow[],
): Promise<number> {
  const inWindow = and(
    eq(googleCalendarEvents.userId, userId),
    eq(googleCalendarEvents.calendarId, calendarId),
    gt(googleCalendarEvents.endsAt, from),
    lt(googleCalendarEvents.startsAt, to),
  );
  const ids = kept.map((r) => r.googleEventId);
  const deleted = await db
    .delete(googleCalendarEvents)
    .where(
      ids.length > 0
        ? and(inWindow, notInArray(googleCalendarEvents.googleEventId, ids))
        : inWindow,
    )
    .returning({ id: googleCalendarEvents.id });
  return deleted.length;
}

/** A calendarList entry as a row. "Selected" is Google's "shown in my list". */
export function toCalendarRow(
  userId: string,
  c: GoogleCalendarListEntry,
  syncedAt: Date,
): NewGoogleCalendarRow | null {
  if (!c.id) return null;
  return {
    userId,
    calendarId: c.id,
    summary: c.summaryOverride ?? c.summary ?? c.id,
    description: c.description ?? null,
    backgroundColor: c.backgroundColor ?? null,
    foregroundColor: c.foregroundColor ?? null,
    isPrimary: c.primary === true,
    selected: c.selected !== false,
    syncedAt,
  };
}

const STATUSES = new Set(['confirmed', 'tentative', 'cancelled']);

/** Private extended properties on events Raoly creates as time blocks. */
export const TIME_BLOCK_MARK = 'raolyTimeBlock';
export const TIME_BLOCK_TASK = 'raolyTaskId';

/**
 * A Google event as a row. All-day events carry `date` (YYYY-MM-DD, end
 * exclusive) instead of `dateTime`: those become midnight UTC of the date.
 * Events without an id or start are skipped.
 */
export function toRow(
  userId: string,
  calendarId: string,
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
    calendarId,
    summary: e.summary?.trim() || '(no title)',
    description: e.description ?? null,
    location: e.location ?? null,
    startsAt,
    endsAt,
    isAllDay,
    status: (STATUSES.has(e.status ?? '') ? e.status : 'confirmed') as
      'confirmed' | 'tentative' | 'cancelled',
    htmlLink: e.htmlLink ?? null,
    hangoutLink: e.hangoutLink ?? null,
    attendees: (e.attendees ?? [])
      .filter((a) => a.email)
      .map((a) => ({
        email: a.email ?? '',
        displayName: a.displayName ?? null,
        responseStatus: a.responseStatus ?? 'needsAction',
      })),
    recurringEventId: e.recurringEventId ?? null,
    // Time blocks Raoly created carry the task in private (only-this-app) properties.
    taskId:
      e.extendedProperties?.private?.[TIME_BLOCK_MARK] === '1'
        ? (e.extendedProperties.private[TIME_BLOCK_TASK] ?? null)
        : null,
    syncedAt,
  };
}
