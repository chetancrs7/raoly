import { Injectable } from '@nestjs/common';
import {
  aiChatMessages,
  aiChatSessions,
  and,
  asc,
  auditLog,
  dashboardLayouts,
  db,
  driveChunks,
  driveFilesIndexed,
  emailLog,
  eq,
  getTableColumns,
  githubAccounts,
  githubCommits,
  githubPullRequests,
  googleAccounts,
  googleCalendarEvents,
  googleCalendars,
  gte,
  lte,
  meetingBriefs,
  meetingNotes,
  notificationSettings,
  projectFiles,
  projectHealthSnapshots,
  projectRepos,
  projects,
  savedViews,
  type SQL,
  taskActivity,
  taskComments,
  taskDependencies,
  taskFiles,
  tasks,
  timeEntries,
  user,
} from '@pm/db';
import type { ExportManifest, ExportQuery } from '@pm/shared';

import { buildFolderName, buildManifest, buildReadme, EXPORT_FILES } from './export-helpers';

/**
 * Per-table cap. A personal account is far below it; if a table ever hits
 * it, the manifest lists it under `truncated` rather than silently cutting.
 */
export const MAX_ROWS_PER_TABLE = 10_000;

export interface ExportedFile {
  name: string;
  data: unknown;
}

export interface BuiltExport {
  folderName: string;
  manifest: ExportManifest;
  readme: string;
  files: ExportedFile[];
}

type DateColumn = Parameters<typeof gte>[0];

/** Every column but `omit` (secrets and, by default, vectors). */
function columnsWithout<T extends Record<string, unknown>, K extends keyof T>(
  columns: T,
  omit: readonly K[],
): Omit<T, K> {
  return Object.fromEntries(
    Object.entries(columns).filter(([key]) => !(omit as readonly string[]).includes(key)),
  ) as Omit<T, K>;
}

@Injectable()
export class ExportService {
  /**
   * Everything the user owns, one array per table (user.json is one
   * object). Scoped by user_id, or through the owning project, task, repo,
   * chat or indexed file for tables without one.
   *
   * Never included: auth state (session, account, verification), OAuth
   * tokens (selected column by column below, so a new secret column isn't
   * exported by accident) and, unless asked, vector embeddings.
   */
  async build(userId: string, query: ExportQuery): Promise<BuiltExport> {
    const dateFrom = query.dateFrom ? new Date(query.dateFrom) : null;
    const dateTo = query.dateTo ? new Date(query.dateTo) : null;
    const { includeEmbeddings, includeAudit } = query;

    /** The date range on the table's own date column (see README "Filters"). */
    const inRange = (col: DateColumn): SQL[] => [
      ...(dateFrom ? [gte(col, dateFrom)] : []),
      ...(dateTo ? [lte(col, dateTo)] : []),
    ];
    const cap = MAX_ROWS_PER_TABLE;

    const taskColumns = includeEmbeddings
      ? getTableColumns(tasks)
      : columnsWithout(getTableColumns(tasks), ['descriptionEmbedding']);
    const chunkColumns = includeEmbeddings
      ? getTableColumns(driveChunks)
      : columnsWithout(getTableColumns(driveChunks), ['embedding']);

    const [
      profile,
      projectRows,
      repoRows,
      taskRows,
      dependencyRows,
      entryRows,
      commentRows,
      activityRows,
      projectFileRows,
      taskFileRows,
      noteRows,
      briefRows,
      chatRows,
      messageRows,
      indexedRows,
      chunkRows,
      viewRows,
      layoutRows,
      notificationRows,
      snapshotRows,
      commitRows,
      pullRows,
      calendarRows,
      eventRows,
      emailRows,
      googleRows,
      githubRows,
      auditRows,
    ] = await Promise.all([
      // Profile only: no auth state lives on this table, but list it anyway.
      db
        .select({
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
          emailVerified: user.emailVerified,
          phoneNumber: user.phoneNumber,
          phoneNumberVerified: user.phoneNumberVerified,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
        })
        .from(user)
        .where(eq(user.id, userId))
        .limit(1),
      db
        .select()
        .from(projects)
        .where(and(eq(projects.userId, userId), ...inRange(projects.createdAt)))
        .orderBy(asc(projects.createdAt))
        .limit(cap),
      db
        .select(getTableColumns(projectRepos))
        .from(projectRepos)
        .innerJoin(projects, eq(projects.id, projectRepos.projectId))
        .where(eq(projects.userId, userId))
        .limit(cap),
      db
        .select(taskColumns)
        .from(tasks)
        .where(and(eq(tasks.userId, userId), ...inRange(tasks.createdAt)))
        .orderBy(asc(tasks.createdAt))
        .limit(cap),
      db
        .select(getTableColumns(taskDependencies))
        .from(taskDependencies)
        .innerJoin(tasks, eq(tasks.id, taskDependencies.taskId))
        .where(eq(tasks.userId, userId))
        .limit(cap),
      db
        .select()
        .from(timeEntries)
        .where(and(eq(timeEntries.userId, userId), ...inRange(timeEntries.startedAt)))
        .orderBy(asc(timeEntries.startedAt))
        .limit(cap),
      db
        .select()
        .from(taskComments)
        .where(and(eq(taskComments.userId, userId), ...inRange(taskComments.createdAt)))
        .orderBy(asc(taskComments.createdAt))
        .limit(cap),
      db
        .select()
        .from(taskActivity)
        .where(and(eq(taskActivity.userId, userId), ...inRange(taskActivity.createdAt)))
        .orderBy(asc(taskActivity.createdAt))
        .limit(cap),
      db
        .select(getTableColumns(projectFiles))
        .from(projectFiles)
        .innerJoin(projects, eq(projects.id, projectFiles.projectId))
        .where(eq(projects.userId, userId))
        .limit(cap),
      db
        .select(getTableColumns(taskFiles))
        .from(taskFiles)
        .innerJoin(tasks, eq(tasks.id, taskFiles.taskId))
        .where(eq(tasks.userId, userId))
        .limit(cap),
      db
        .select()
        .from(meetingNotes)
        .where(and(eq(meetingNotes.userId, userId), ...inRange(meetingNotes.eventStartAt)))
        .limit(cap),
      db
        .select()
        .from(meetingBriefs)
        .where(and(eq(meetingBriefs.userId, userId), ...inRange(meetingBriefs.eventStartAt)))
        .limit(cap),
      db
        .select()
        .from(aiChatSessions)
        .where(and(eq(aiChatSessions.userId, userId), ...inRange(aiChatSessions.createdAt)))
        .limit(cap),
      db
        .select(getTableColumns(aiChatMessages))
        .from(aiChatMessages)
        .innerJoin(aiChatSessions, eq(aiChatSessions.id, aiChatMessages.sessionId))
        .where(and(eq(aiChatSessions.userId, userId), ...inRange(aiChatMessages.createdAt)))
        .orderBy(asc(aiChatMessages.createdAt))
        .limit(cap),
      db.select().from(driveFilesIndexed).where(eq(driveFilesIndexed.userId, userId)).limit(cap),
      db
        .select(chunkColumns)
        .from(driveChunks)
        .innerJoin(driveFilesIndexed, eq(driveFilesIndexed.id, driveChunks.fileIndexId))
        .where(eq(driveFilesIndexed.userId, userId))
        .limit(cap),
      db.select().from(savedViews).where(eq(savedViews.userId, userId)).limit(cap),
      db.select().from(dashboardLayouts).where(eq(dashboardLayouts.userId, userId)),
      db.select().from(notificationSettings).where(eq(notificationSettings.userId, userId)),
      db
        .select(getTableColumns(projectHealthSnapshots))
        .from(projectHealthSnapshots)
        .innerJoin(projects, eq(projects.id, projectHealthSnapshots.projectId))
        .where(and(eq(projects.userId, userId), ...inRange(projectHealthSnapshots.snapshotAt)))
        .limit(cap),
      db
        .select(getTableColumns(githubCommits))
        .from(githubCommits)
        .innerJoin(projectRepos, eq(projectRepos.id, githubCommits.repoId))
        .innerJoin(projects, eq(projects.id, projectRepos.projectId))
        .where(and(eq(projects.userId, userId), ...inRange(githubCommits.committedAt)))
        .limit(cap),
      db
        .select(getTableColumns(githubPullRequests))
        .from(githubPullRequests)
        .innerJoin(projectRepos, eq(projectRepos.id, githubPullRequests.repoId))
        .innerJoin(projects, eq(projects.id, projectRepos.projectId))
        .where(and(eq(projects.userId, userId), ...inRange(githubPullRequests.createdAt)))
        .limit(cap),
      db.select().from(googleCalendars).where(eq(googleCalendars.userId, userId)).limit(cap),
      db
        .select()
        .from(googleCalendarEvents)
        .where(
          and(eq(googleCalendarEvents.userId, userId), ...inRange(googleCalendarEvents.startsAt)),
        )
        .limit(cap),
      db
        .select()
        .from(emailLog)
        .where(and(eq(emailLog.userId, userId), ...inRange(emailLog.sentAt)))
        .limit(cap),
      // Which accounts are connected, never their tokens.
      db
        .select({
          id: googleAccounts.id,
          email: googleAccounts.email,
          scopes: googleAccounts.scopes,
          connectedAt: googleAccounts.connectedAt,
          updatedAt: googleAccounts.updatedAt,
        })
        .from(googleAccounts)
        .where(eq(googleAccounts.userId, userId)),
      db
        .select({
          id: githubAccounts.id,
          githubUserId: githubAccounts.githubUserId,
          username: githubAccounts.username,
          avatarUrl: githubAccounts.avatarUrl,
          scopes: githubAccounts.scopes,
          connectedAt: githubAccounts.connectedAt,
          updatedAt: githubAccounts.updatedAt,
        })
        .from(githubAccounts)
        .where(eq(githubAccounts.userId, userId)),
      includeAudit
        ? db
            .select()
            .from(auditLog)
            .where(and(eq(auditLog.userId, userId), ...inRange(auditLog.createdAt)))
            .orderBy(asc(auditLog.createdAt))
            .limit(cap)
        : Promise.resolve([]),
    ]);

    // One file for both kinds of Drive attachment, each row saying its parent.
    const attachments = [
      ...projectFileRows.map((f) => ({ ...f, parentType: 'project' as const })),
      ...taskFileRows.map((f) => ({ ...f, parentType: 'task' as const })),
    ];

    const tables: Record<keyof typeof EXPORT_FILES, unknown[] | null> = {
      user: null,
      projects: projectRows,
      project_repos: repoRows,
      tasks: taskRows,
      task_dependencies: dependencyRows,
      time_entries: entryRows,
      task_comments: commentRows,
      task_activity: activityRows,
      attachments,
      meeting_notes: noteRows,
      meeting_briefs: briefRows,
      ai_chat_sessions: chatRows,
      ai_chat_messages: messageRows,
      drive_files_indexed: indexedRows,
      drive_chunks: chunkRows,
      saved_views: viewRows,
      dashboard_layouts: layoutRows,
      notification_settings: notificationRows,
      project_health_snapshots: snapshotRows,
      github_commits: commitRows,
      github_pull_requests: pullRows,
      google_calendars: calendarRows,
      google_calendar_events: eventRows,
      email_log: emailRows,
      google_accounts: googleRows,
      github_accounts: githubRows,
      audit_log: includeAudit ? auditRows : null,
    };

    const counts: Record<string, number> = { user: profile.length };
    const truncated: string[] = [];
    const files: ExportedFile[] = [{ name: EXPORT_FILES.user, data: profile.at(0) ?? null }];
    for (const [key, rows] of Object.entries(tables) as [
      keyof typeof EXPORT_FILES,
      unknown[] | null,
    ][]) {
      if (rows === null) continue;
      counts[key] = rows.length;
      // Attachments merge two capped queries; each half is checked on its own.
      if (rows.length >= cap) truncated.push(key);
      files.push({ name: EXPORT_FILES[key], data: rows });
    }
    if (projectFileRows.length >= cap || taskFileRows.length >= cap) truncated.push('attachments');

    const manifest = buildManifest({
      userId,
      dateFrom,
      dateTo,
      includeEmbeddings,
      includeAudit,
      counts,
      truncated: [...new Set(truncated)],
    });
    return {
      folderName: buildFolderName(new Date(manifest.exportDate)),
      manifest,
      readme: buildReadme(manifest),
      files,
    };
  }
}
