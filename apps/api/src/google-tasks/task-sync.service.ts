import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, asc, db, eq, googleAccounts, projects, sql, tasks } from '@pm/db';
import { type ApiError, GOOGLE_SCOPES, type SyncAllResult, type SyncTaskResult } from '@pm/shared';

import { GoogleApiService } from '../google';
import { UserTimeZoneService } from '../time-zone';
import {
  googleErrorMessage,
  googleStatus,
  type GoogleTask,
  type GoogleTasksApi,
  GoogleTasksClient,
} from './google-tasks.client';

type TaskRow = typeof tasks.$inferSelect;

/** Google's limits: a title is at most 1024 characters, notes 8192. */
const MAX_TITLE = 1024;
const MAX_NOTES = 8192;

/** Why a user's tasks can't be pushed right now, or null when they can. */
export type NotReady = 'not_connected' | 'not_granted';

function forbidden(message: string): ForbiddenException {
  return new ForbiddenException({ error: { code: 'FORBIDDEN', message } } satisfies ApiError);
}

/** One sync run: one API client, and what this run learned about lists. */
interface Run {
  userId: string;
  api: GoogleTasksApi;
  timeZone: string;
  /** projectId → Google list id, once known (and checked, in a full sync). */
  lists: Map<string, string>;
  /** Projects whose list this run re-created; each at most once. */
  recreated: Set<string>;
}

/**
 * One-way mirror of tasks into Google Tasks: each project is a Google Tasks
 * list (named after the project), each task a Google task in it, and each
 * subtask nested under its parent. Nothing is ever read back or deleted in
 * Google; deleting a task here leaves its Google copy alone.
 *
 * Things deleted on Google's side come back: a missing task is re-created
 * (new id), a missing list too, with its tasks.
 *
 * One sync per user at a time (save pushes, Sync now and the 30-minute job
 * all come through here), so two runs can never both create the same task.
 */
@Injectable()
export class TaskSyncService {
  private readonly logger = new Logger(TaskSyncService.name);
  private readonly running = new Map<string, Promise<unknown>>();

  constructor(
    private readonly google: GoogleApiService,
    private readonly client: GoogleTasksClient,
    private readonly zones: UserTimeZoneService,
  ) {}

  async notReady(userId: string): Promise<NotReady | null> {
    const scopes = await this.google.grantedScopes(userId);
    if (!scopes) return 'not_connected';
    return scopes.includes(GOOGLE_SCOPES.tasks) ? null : 'not_granted';
  }

  /** Create or update one task (and its list, and its parent if needed). */
  syncOne(userId: string, taskId: string): Promise<SyncTaskResult> {
    return this.exclusive(userId, async () => {
      if (!(await findTask(userId, taskId))) {
        throw new NotFoundException({
          error: { code: 'NOT_FOUND', message: 'Task not found' },
        } satisfies ApiError);
      }
      const run = await this.start(userId);
      return this.push(run, taskId);
    });
  }

  /**
   * Every task of the user, parents before subtasks. Lists are checked first
   * (re-created if deleted in Google, renamed if the project was). One task
   * failing is recorded and the rest carry on.
   */
  syncAll(userId: string): Promise<SyncAllResult> {
    return this.exclusive(userId, async () => {
      const run = await this.start(userId);
      const ids = (
        await db
          .select({ id: tasks.id })
          .from(tasks)
          .where(eq(tasks.userId, userId))
          .orderBy(sql`${tasks.parentTaskId} is not null`, asc(tasks.createdAt))
      ).map((r) => r.id);

      const result: SyncAllResult = {
        total: ids.length,
        created: 0,
        updated: 0,
        failed: 0,
        errors: [],
      };
      const checked = new Set<string>();
      for (const id of ids) {
        try {
          const task = await findTask(userId, id);
          if (!task) continue; // deleted meanwhile
          if (!checked.has(task.projectId)) {
            checked.add(task.projectId);
            await this.checkList(run, task.projectId);
          }
          const { action } = await this.push(run, id);
          result[action]++;
        } catch (err) {
          if (err instanceof ForbiddenException) throw err; // access revoked: stop
          result.failed++;
          result.errors.push({ taskId: id, message: googleErrorMessage(err) });
          this.logger.warn(`Google Tasks sync failed for task ${id}: ${googleErrorMessage(err)}`);
        }
      }
      return result;
    });
  }

  /* ----- internals ----- */

  private async exclusive<T>(userId: string, work: () => Promise<T>): Promise<T> {
    const previous = this.running.get(userId) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(work);
    this.running.set(userId, next);
    try {
      return await next;
    } finally {
      if (this.running.get(userId) === next) this.running.delete(userId);
    }
  }

  private async start(userId: string): Promise<Run> {
    const reason = await this.notReady(userId);
    if (reason === 'not_connected') {
      throw forbidden('Google isn’t connected. Connect it in Settings → Integrations.');
    }
    if (reason === 'not_granted') {
      throw forbidden('Google Tasks access wasn’t granted. Reconnect Google and allow Tasks.');
    }
    return {
      userId,
      api: await this.client.forUser(userId),
      timeZone: await this.zones.get(userId),
      lists: new Map(),
      recreated: new Set(),
    };
  }

  /** Push one task (fresh from the database). Parents go first. */
  private async push(run: Run, taskId: string): Promise<SyncTaskResult> {
    const task = await findTask(run.userId, taskId);
    if (!task) throw new Error('Task no longer exists');
    const body = toGoogleTask(task, run.timeZone);
    const listId = await this.listFor(run, task.projectId);
    const parent = await this.parentGoogleId(run, task);

    if (task.googleTaskId) {
      try {
        const res = await run.api.tasks.patch({
          tasklist: listId,
          task: task.googleTaskId,
          requestBody: body,
        });
        // Parents can't change here, but a task moved by hand in Google goes back.
        if ((res.data.parent ?? undefined) !== parent) {
          await run.api.tasks.move({ tasklist: listId, task: task.googleTaskId, parent });
        }
        return { taskId: task.id, googleTaskId: task.googleTaskId, action: 'updated' };
      } catch (err) {
        if (googleStatus(err) !== 404) throw err;
        this.logger.warn(`Google task ${task.googleTaskId} is gone; creating it again`);
      }
    }
    return { taskId: task.id, googleTaskId: await this.insert(run, task), action: 'created' };
  }

  private async insert(run: Run, task: TaskRow): Promise<string> {
    const listId = await this.listFor(run, task.projectId);
    const parent = await this.parentGoogleId(run, task);
    try {
      const res = await run.api.tasks.insert({
        tasklist: listId,
        parent,
        requestBody: withoutNulls(toGoogleTask(task, run.timeZone)),
      });
      const id = res.data.id;
      if (!id) throw new Error('Google returned no task id');
      await db
        .update(tasks)
        .set({ googleTaskId: id })
        .where(and(eq(tasks.id, task.id), eq(tasks.userId, run.userId)));
      return id;
    } catch (err) {
      if (googleStatus(err) !== 404) throw err;
      // The list or the parent is gone in Google. Find out which, fix it, retry once.
      if (await this.listExists(run, listId)) {
        if (!task.parentTaskId) throw err;
        await db
          .update(tasks)
          .set({ googleTaskId: null })
          .where(and(eq(tasks.id, task.parentTaskId), eq(tasks.userId, run.userId)));
      } else {
        if (run.recreated.has(task.projectId)) throw err;
        await this.recreateList(run, task.projectId);
      }
      const fresh = await findTask(run.userId, task.id);
      if (!fresh) throw new Error('Task no longer exists');
      return this.insert(run, { ...fresh, googleTaskId: null });
    }
  }

  /** The parent's Google id, pushing the parent first if it has none yet. */
  private async parentGoogleId(run: Run, task: TaskRow): Promise<string | undefined> {
    if (!task.parentTaskId) return undefined;
    const parent = await findTask(run.userId, task.parentTaskId);
    if (!parent) return undefined;
    return parent.googleTaskId ?? (await this.push(run, parent.id)).googleTaskId;
  }

  /** The project's list id: known, stored, or a new list. */
  private async listFor(run: Run, projectId: string): Promise<string> {
    const known = run.lists.get(projectId);
    if (known) return known;
    const project = await findProject(run.userId, projectId);
    if (!project) throw new Error('Project no longer exists');
    const id = project.googleTaskListId ?? (await this.createList(run, project));
    run.lists.set(projectId, id);
    return id;
  }

  /** Full syncs check each list: re-create it if deleted, rename it if the project was. */
  private async checkList(run: Run, projectId: string): Promise<void> {
    const project = await findProject(run.userId, projectId);
    if (!project?.googleTaskListId) return; // created on first push
    try {
      const res = await run.api.tasklists.get({ tasklist: project.googleTaskListId });
      const title = listTitle(project.name);
      if (res.data.title !== title) {
        await run.api.tasklists.patch({
          tasklist: project.googleTaskListId,
          requestBody: { title },
        });
      }
      run.lists.set(projectId, project.googleTaskListId);
    } catch (err) {
      if (googleStatus(err) !== 404) throw err;
      await this.recreateList(run, projectId);
    }
  }

  private async listExists(run: Run, listId: string): Promise<boolean> {
    try {
      await run.api.tasklists.get({ tasklist: listId });
      return true;
    } catch (err) {
      if (googleStatus(err) === 404) return false;
      throw err;
    }
  }

  private async createList(run: Run, project: { id: string; name: string }): Promise<string> {
    const res = await run.api.tasklists.insert({ requestBody: { title: listTitle(project.name) } });
    const id = res.data.id;
    if (!id) throw new Error('Google returned no task list id');
    await db
      .update(projects)
      .set({ googleTaskListId: id })
      .where(and(eq(projects.id, project.id), eq(projects.userId, run.userId)));
    return id;
  }

  /** The list was deleted in Google: a new one, and every task of the project goes again. */
  private async recreateList(run: Run, projectId: string): Promise<void> {
    run.recreated.add(projectId);
    const project = await findProject(run.userId, projectId);
    if (!project) throw new Error('Project no longer exists');
    this.logger.warn(`Google Tasks list for project ${projectId} is gone; creating it again`);
    const id = await this.createList(run, project);
    await db
      .update(tasks)
      .set({ googleTaskId: null })
      .where(and(eq(tasks.projectId, projectId), eq(tasks.userId, run.userId)));
    run.lists.set(projectId, id);
  }
}

/* ----- data and mapping ----- */

async function findTask(userId: string, id: string): Promise<TaskRow | undefined> {
  return (
    await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
      .limit(1)
  ).at(0);
}

async function findProject(
  userId: string,
  id: string,
): Promise<{ id: string; name: string; googleTaskListId: string | null } | undefined> {
  return (
    await db
      .select({ id: projects.id, name: projects.name, googleTaskListId: projects.googleTaskListId })
      .from(projects)
      .where(and(eq(projects.id, id), eq(projects.userId, userId)))
      .limit(1)
  ).at(0);
}

/** Users whose Google connection includes Tasks (for the 30-minute job). */
export async function usersWithTasksAccess(): Promise<string[]> {
  const rows = await db
    .select({ userId: googleAccounts.userId, scopes: googleAccounts.scopes })
    .from(googleAccounts);
  return rows.filter((r) => r.scopes.includes(GOOGLE_SCOPES.tasks)).map((r) => r.userId);
}

function listTitle(name: string): string {
  return name.slice(0, MAX_TITLE);
}

/** The calendar day of an instant in a time zone: "2026-11-20". */
export function dayIn(date: Date, timeZone: string): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/**
 * A task as Google Tasks has it.
 * - Done and cancelled are both "completed" (off the to-do list); cancelled
 *   ones say so in the title.
 * - `due` is a day: Google ignores the time, so it gets midnight UTC of the
 *   task's day in the user's time zone.
 * - Notes: the description, then priority (unless medium) and tags.
 * - Nulls clear a field on update; an insert leaves them out.
 */
export function toGoogleTask(task: TaskRow, timeZone: string): GoogleTask {
  const closed = task.status === 'done' || task.status === 'cancelled';
  const title = task.status === 'cancelled' ? `[Cancelled] ${task.title}` : task.title;
  const meta = [
    task.priority !== 'medium' ? `Priority: ${task.priority}` : null,
    task.tags?.length ? `Tags: ${task.tags.join(', ')}` : null,
  ].filter((p): p is string => p !== null);
  const notes = [task.description, meta.join(' · ')].filter((p) => p).join('\n\n');
  return {
    title: title.slice(0, MAX_TITLE),
    notes: notes ? notes.slice(0, MAX_NOTES) : null,
    due: task.dueAt ? `${dayIn(task.dueAt, timeZone)}T00:00:00.000Z` : null,
    status: closed ? 'completed' : 'needsAction',
    // Reopening clears Google's completion time; completing lets Google set it.
    ...(closed ? {} : { completed: null }),
  };
}

function withoutNulls(task: GoogleTask): GoogleTask {
  return Object.fromEntries(Object.entries(task).filter(([, v]) => v !== null));
}
