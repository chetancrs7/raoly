import {
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, db, eq, googleCalendarEvents, googleCalendars, isNull, tasks } from '@pm/db';
import {
  type ApiError,
  type BlockTimeInput,
  type BlockTimeResult,
  GOOGLE_SCOPES,
  type Task,
  type UpdateBlockTimeInput,
} from '@pm/shared';

import { AuditService } from '../audit';
import { env } from '../env';
import { GoogleApiService } from '../google';
import { googleErrorMessage, googleStatus } from '../google/google-errors';
import { ProjectsService } from '../projects';
import { TaskActivityService } from '../task-activity';
import { TasksService } from '../tasks';
import { TIME_BLOCK_MARK, TIME_BLOCK_TASK, toRow, upsertEvents } from './calendar-sync.service';
import { GoogleCalendarClient, type GoogleEvent } from './google-calendar.client';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Further back than this is probably a wrong date, not backdating. */
const MAX_PAST_DAYS = 7;
const MAX_FUTURE_DAYS = 366;
/** Google Calendar's "Sage": green, like the design's time blocks. */
const BLOCK_COLOR_ID = '2';

const ALREADY_BLOCKED = 'This task already has a time block. Remove it first.';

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
    private readonly activity: TaskActivityService,
    private readonly audit: AuditService,
  ) {}

  async block(userId: string, taskId: string, input: BlockTimeInput): Promise<BlockTimeResult> {
    await this.requireEventsAccess(userId);
    const task = await this.tasks.get(userId, taskId); // 404 unless yours
    if (task.googleCalendarEventId) {
      throw new ConflictException(apiError('CONFLICT', ALREADY_BLOCKED));
    }
    const { startAt, endAt } = blockTimes(input);
    const created = await this.insertEvent(userId, task, startAt, endAt);
    const eventId = created.id ?? '';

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
      throw new ConflictException(apiError('CONFLICT', ALREADY_BLOCKED));
    }

    await this.mirror(userId, created);
    this.recordBlock(userId, task.id, startAt, endAt, false);
    this.audit.record({
      userId,
      entity: 'task',
      entityId: task.id,
      action: 'block',
      before: null,
      after: blockSnapshot(eventId, startAt, endAt),
      context: { primaryLabel: task.title, secondaryLabel: null },
    });
    return result(task.id, eventId, startAt, endAt, created);
  }

  /**
   * Move and/or resize the block (PATCH the Google event's start and end).
   * If the event is gone at Google (deleted there), it's created again at the
   * new time: Raoly is the source of truth for the block, so "put it here"
   * holds either way, and the task then points at the new event.
   * 404 when the task has no block; otherwise the same rules as blocking.
   */
  async update(
    userId: string,
    taskId: string,
    input: UpdateBlockTimeInput,
  ): Promise<BlockTimeResult> {
    await this.requireEventsAccess(userId);
    const task = await this.tasks.get(userId, taskId);
    const oldId = task.googleCalendarEventId;
    if (!oldId) {
      throw new NotFoundException(apiError('NOT_FOUND', 'This task has no time block'));
    }
    const { startAt, endAt } = blockTimes(input);

    const api = await this.client.forUser(userId);
    let event: GoogleEvent;
    try {
      const res = await api.events.patch({
        calendarId: 'primary',
        eventId: oldId,
        requestBody: {
          start: { dateTime: startAt.toISOString() },
          end: { dateTime: endAt.toISOString() },
        },
      });
      event = res.data;
    } catch (err) {
      const status = googleStatus(err);
      if (status !== 404 && status !== 410) throw viaGoogle(err);
      this.logger.log(`Block ${oldId} is gone at Google; creating it again`);
      event = await this.insertEvent(userId, task, startAt, endAt);
    }
    const eventId = event.id ?? oldId;

    // Only if the task still has the block we moved (not removed or replaced meanwhile).
    const saved = await db
      .update(tasks)
      .set({ googleCalendarEventId: eventId, timeBlockStartsAt: startAt, timeBlockEndsAt: endAt })
      .where(
        and(
          eq(tasks.id, task.id),
          eq(tasks.userId, userId),
          eq(tasks.googleCalendarEventId, oldId),
        ),
      )
      .returning({ id: tasks.id });
    if (saved.length === 0) {
      if (eventId !== oldId) await this.deleteAtGoogle(userId, eventId).catch(() => undefined);
      throw new ConflictException(
        apiError('CONFLICT', 'This block was removed or changed meanwhile. Reload and try again.'),
      );
    }

    if (eventId !== oldId) await this.forget(userId, oldId);
    await this.mirror(userId, event);
    this.recordBlock(userId, task.id, startAt, endAt, true);
    // A move or resize: the block before and after.
    this.audit.record({
      userId,
      entity: 'task',
      entityId: task.id,
      action: 'block',
      before:
        task.timeBlockStartsAt && task.timeBlockEndsAt
          ? blockSnapshot(oldId, new Date(task.timeBlockStartsAt), new Date(task.timeBlockEndsAt))
          : { googleCalendarEventId: oldId },
      after: blockSnapshot(eventId, startAt, endAt),
      context: { primaryLabel: task.title, secondaryLabel: null },
    });
    return result(task.id, eventId, startAt, endAt, event);
  }

  private recordBlock(userId: string, taskId: string, startAt: Date, endAt: Date, moved: boolean) {
    this.activity.record({
      userId,
      taskId,
      kind: 'blocked_time',
      payload: {
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        durationMinutes: Math.round((endAt.getTime() - startAt.getTime()) / 60_000),
        ...(moved ? { moved: true } : {}),
      },
    });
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
    await this.forget(userId, eventId);
    this.activity.record({ userId, taskId: task.id, kind: 'unblocked_time' });
    this.audit.record({
      userId,
      entity: 'task',
      entityId: task.id,
      action: 'unblock',
      before:
        task.timeBlockStartsAt && task.timeBlockEndsAt
          ? blockSnapshot(eventId, new Date(task.timeBlockStartsAt), new Date(task.timeBlockEndsAt))
          : { googleCalendarEventId: eventId },
      after: null,
      context: { primaryLabel: task.title, secondaryLabel: null },
    });
  }

  /** Creates the block's event on the primary calendar. */
  private async insertEvent(
    userId: string,
    task: Task,
    startAt: Date,
    endAt: Date,
  ): Promise<GoogleEvent> {
    const project = await this.projects.get(userId, task.projectId).catch(() => null);
    const taskUrl = `${env.WEB_URL}/tasks/${task.id}`;
    const api = await this.client.forUser(userId);
    let created: GoogleEvent;
    try {
      const res = await api.events.insert({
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
      created = res.data;
    } catch (err) {
      throw viaGoogle(err);
    }
    if (!created.id) throw viaGoogle(new Error('Google returned no event id'));
    return created;
  }

  /** Show the event right away, without waiting for the next calendar sync. */
  private async mirror(userId: string, event: GoogleEvent): Promise<void> {
    const primary = await primaryCalendarId(userId);
    const row = primary ? toRow(userId, primary, event, new Date()) : null;
    if (!row) return;
    await upsertEvents([row]).catch((e: unknown) => {
      this.logger.warn(`Mirroring block ${event.id ?? '?'} failed: ${googleErrorMessage(e)}`);
    });
  }

  /** Drops an event from the mirror. */
  private async forget(userId: string, eventId: string): Promise<void> {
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

/** Start and end, within 7 days back to a year ahead (409 otherwise). */
function blockTimes(input: BlockTimeInput | UpdateBlockTimeInput): { startAt: Date; endAt: Date } {
  const startAt = new Date(input.startAt);
  const now = Date.now();
  if (startAt.getTime() < now - MAX_PAST_DAYS * DAY_MS) {
    throw new ConflictException(apiError('CONFLICT', 'Start is more than 7 days in the past'));
  }
  if (startAt.getTime() > now + MAX_FUTURE_DAYS * DAY_MS) {
    throw new ConflictException(apiError('CONFLICT', 'Start is more than a year ahead'));
  }
  return { startAt, endAt: new Date(startAt.getTime() + input.durationMinutes * 60_000) };
}

function result(
  taskId: string,
  eventId: string,
  startAt: Date,
  endAt: Date,
  event: GoogleEvent,
): BlockTimeResult {
  return {
    taskId,
    googleCalendarEventId: eventId,
    startAt: startAt.toISOString(),
    endAt: endAt.toISOString(),
    htmlLink: event.htmlLink ?? null,
  };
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

/** A time block as the audit log keeps it. */
function blockSnapshot(googleCalendarEventId: string, startAt: Date, endAt: Date) {
  return {
    googleCalendarEventId,
    startAt: startAt.toISOString(),
    endAt: endAt.toISOString(),
    durationMinutes: Math.round((endAt.getTime() - startAt.getTime()) / 60_000),
  };
}
