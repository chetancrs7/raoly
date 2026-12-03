import {
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { and, db, eq, googleCalendarEvents, googleCalendars, isNull, tasks } from '@pm/db';
import {
  type ApiError,
  type BlockTimeInput,
  type BlockTimeResult,
  GOOGLE_SCOPES,
} from '@pm/shared';

import { env } from '../env';
import { GoogleApiService } from '../google';
import { googleErrorMessage, googleStatus } from '../google/google-errors';
import { ProjectsService } from '../projects';
import { TasksService } from '../tasks';
import { TIME_BLOCK_MARK, TIME_BLOCK_TASK, toRow, upsertEvents } from './calendar-sync.service';
import { GoogleCalendarClient } from './google-calendar.client';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Further back than this is probably a wrong date, not backdating. */
const MAX_PAST_DAYS = 7;
const MAX_FUTURE_DAYS = 366;
/** Google Calendar's "Sage": green, like the design's time blocks. */
const BLOCK_COLOR_ID = '2';

function apiError(code: ApiError['error']['code'], message: string): ApiError {
  return { error: { code, message } };
}

/**
 * Time blocks: a task's time on the primary Google Calendar, as an event
 * Raoly creates and can delete. One block per task. The event carries the
 * task in private extended properties (only this app sees them), which is
 * how the mirror tells blocks from other events. Title changes aren't
 * pushed; deleting a task leaves its block (documented v1 limits).
 */
@Injectable()
export class TimeBlocksService {
  private readonly logger = new Logger(TimeBlocksService.name);

  constructor(
    private readonly google: GoogleApiService,
    private readonly client: GoogleCalendarClient,
    private readonly tasks: TasksService,
    private readonly projects: ProjectsService,
  ) {}

  async block(userId: string, taskId: string, input: BlockTimeInput): Promise<BlockTimeResult> {
    await this.requireEventsAccess(userId);
    const task = await this.tasks.get(userId, taskId); // 404 unless yours
    if (task.googleCalendarEventId) {
      throw new ConflictException(
        apiError('CONFLICT', 'This task already has a time block. Remove it first.'),
      );
    }
    const startAt = new Date(input.startAt);
    const now = Date.now();
    if (startAt.getTime() < now - MAX_PAST_DAYS * DAY_MS) {
      throw new ConflictException(apiError('CONFLICT', 'Start is more than 7 days in the past'));
    }
    if (startAt.getTime() > now + MAX_FUTURE_DAYS * DAY_MS) {
      throw new ConflictException(apiError('CONFLICT', 'Start is more than a year ahead'));
    }
    const endAt = new Date(startAt.getTime() + input.durationMinutes * 60_000);
    const project = await this.projects.get(userId, task.projectId).catch(() => null);
    const taskUrl = `${env.WEB_URL}/tasks/${task.id}`;

    const api = await this.client.forUser(userId);
    let created;
    try {
      created = await api.events.insert({
        calendarId: 'primary',
        requestBody: {
          summary: task.title,
          description: [
            project ? `Project: ${project.name}` : null,
            task.description,
            `Time block from Raoly: ${taskUrl}`,
          ]
            .filter(Boolean)
            .join('\n\n'),
          start: { dateTime: startAt.toISOString() },
          end: { dateTime: endAt.toISOString() },
          colorId: BLOCK_COLOR_ID,
          extendedProperties: { private: { [TIME_BLOCK_MARK]: '1', [TIME_BLOCK_TASK]: task.id } },
        },
      });
    } catch (err) {
      throw viaGoogle(err);
    }
    const eventId = created.data.id;
    if (!eventId) throw viaGoogle(new Error('Google returned no event id'));

    // Only if still unblocked: of two racing requests, one wins; the other's event goes.
    const claimed = await db
      .update(tasks)
      .set({ googleCalendarEventId: eventId, timeBlockStartsAt: startAt, timeBlockEndsAt: endAt })
      .where(
        and(eq(tasks.id, task.id), eq(tasks.userId, userId), isNull(tasks.googleCalendarEventId)),
      )
      .returning({ id: tasks.id });
    if (claimed.length === 0) {
      await this.deleteAtGoogle(userId, eventId).catch(() => undefined);
      throw new ConflictException(
        apiError('CONFLICT', 'This task already has a time block. Remove it first.'),
      );
    }

    // Show it right away, without waiting for the next calendar sync.
    const primary = await primaryCalendarId(userId);
    const row = primary ? toRow(userId, primary, created.data, new Date()) : null;
    if (row)
      await upsertEvents([row]).catch((e: unknown) => {
        this.logger.warn(`Mirroring the new block failed: ${googleErrorMessage(e)}`);
      });

    return {
      taskId: task.id,
      googleCalendarEventId: eventId,
      startAt: startAt.toISOString(),
      endAt: endAt.toISOString(),
      htmlLink: created.data.htmlLink ?? null,
    };
  }

  /**
   * Remove the block. Idempotent: no block is a no-op.
   * - Gone at Google already (404/410): cleared here too.
   * - Google unreachable for good (disconnected, or access revoked): cleared
   *   here; the event stays in Google for you to delete.
   * - Google failing now (5xx, network): 502 and kept, so you can retry.
   */
  async unblock(userId: string, taskId: string): Promise<void> {
    const task = await this.tasks.get(userId, taskId);
    const eventId = task.googleCalendarEventId;
    if (!eventId) return;

    const scopes = await this.google.grantedScopes(userId);
    if (scopes?.includes(GOOGLE_SCOPES.calendarEvents)) {
      try {
        await this.deleteAtGoogle(userId, eventId);
      } catch (err) {
        const status = googleStatus(err);
        const lostAccess = err instanceof ForbiddenException || status === 401 || status === 403;
        if (!lostAccess) throw viaGoogle(err);
        this.logger.warn(`Couldn’t delete block ${eventId} at Google (no access); clearing here`);
      }
    }

    await db
      .update(tasks)
      .set({ googleCalendarEventId: null, timeBlockStartsAt: null, timeBlockEndsAt: null })
      .where(and(eq(tasks.id, task.id), eq(tasks.userId, userId)));
    await db
      .delete(googleCalendarEvents)
      .where(
        and(
          eq(googleCalendarEvents.userId, userId),
          eq(googleCalendarEvents.googleEventId, eventId),
        ),
      );
  }

  /** Deletes the event; already gone (404/410) counts as done. */
  private async deleteAtGoogle(userId: string, eventId: string): Promise<void> {
    const api = await this.client.forUser(userId);
    try {
      await api.events.delete({ calendarId: 'primary', eventId });
    } catch (err) {
      const status = googleStatus(err);
      if (status === 404 || status === 410) return;
      throw err;
    }
  }

  private async requireEventsAccess(userId: string): Promise<void> {
    const scopes = await this.google.grantedScopes(userId);
    if (!scopes) {
      throw new ForbiddenException(
        apiError('FORBIDDEN', 'Google isn’t connected. Connect it in Settings → Integrations.'),
      );
    }
    if (!scopes.includes(GOOGLE_SCOPES.calendarEvents)) {
      throw new ForbiddenException(
        apiError(
          'FORBIDDEN',
          'Raoly can’t create calendar events yet. Reconnect Google in Settings → Integrations.',
        ),
      );
    }
  }
}

async function primaryCalendarId(userId: string): Promise<string | null> {
  const rows = await db
    .select({ calendarId: googleCalendars.calendarId })
    .from(googleCalendars)
    .where(and(eq(googleCalendars.userId, userId), eq(googleCalendars.isPrimary, true)))
    .limit(1);
  return rows.at(0)?.calendarId ?? null;
}

/** A Google failure as our 502 (an HttpException passes through). */
function viaGoogle(err: unknown): HttpException {
  if (err instanceof HttpException) return err;
  return new HttpException(apiError('INTERNAL', googleErrorMessage(err)), 502);
}
