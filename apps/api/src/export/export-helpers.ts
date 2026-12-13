import { EXPORT_SCHEMA_VERSION, type ExportManifest } from '@pm/shared';

/** File per table, in the order they're written (and listed in README.md). */
export const EXPORT_FILES = {
  user: 'user.json',
  projects: 'projects.json',
  project_repos: 'project_repos.json',
  tasks: 'tasks.json',
  task_dependencies: 'task_dependencies.json',
  time_entries: 'time_entries.json',
  task_comments: 'task_comments.json',
  task_activity: 'task_activity.json',
  attachments: 'attachments.json',
  meeting_notes: 'meeting_notes.json',
  meeting_briefs: 'meeting_briefs.json',
  ai_chat_sessions: 'ai_chat_sessions.json',
  ai_chat_messages: 'ai_chat_messages.json',
  drive_files_indexed: 'drive_files_indexed.json',
  drive_chunks: 'drive_chunks.json',
  saved_views: 'saved_views.json',
  dashboard_layouts: 'dashboard_layouts.json',
  user_preferences: 'user_preferences.json',
  project_health_snapshots: 'project_health_snapshots.json',
  github_commits: 'github_commits.json',
  github_pull_requests: 'github_pull_requests.json',
  google_calendars: 'google_calendars.json',
  google_calendar_events: 'google_calendar_events.json',
  email_log: 'email_log.json',
  google_accounts: 'google_accounts.json',
  github_accounts: 'github_accounts.json',
  audit_log: 'audit_log.json',
} as const;

/** What each file holds, for README.md. */
const DESCRIPTIONS: Record<keyof typeof EXPORT_FILES, string> = {
  user: 'Your profile: name, email, image, phone (one object, no auth state)',
  projects: 'Projects',
  project_repos: 'GitHub repositories linked to projects',
  tasks: 'Tasks, subtasks included (parentTaskId)',
  task_dependencies: 'Blocked-by links: taskId is blocked by dependsOnTaskId',
  time_entries: 'Tracked time: manual, timer and pomodoro',
  task_comments: 'Comments on tasks',
  task_activity: 'Task activity timeline',
  attachments: 'Drive files attached to projects and tasks (pointers, not the files)',
  meeting_notes: 'Your meeting prep notes',
  meeting_briefs: 'AI meeting briefs',
  ai_chat_sessions: 'AI chats',
  ai_chat_messages: 'AI chat messages',
  drive_files_indexed: 'Drive files indexed for search',
  drive_chunks: 'Text chunks of those files (embeddings only if requested)',
  saved_views: 'Saved task and time views',
  dashboard_layouts: 'Dashboard widget order and visibility',
  user_preferences: 'Notification, digest schedule and idle detection preferences',
  project_health_snapshots: 'Nightly project health scores',
  github_commits: 'Synced commits',
  github_pull_requests: 'Synced pull requests',
  google_calendars: 'Your Google calendars',
  google_calendar_events: 'Synced calendar events',
  email_log: 'Emails the app sent you (recipient, subject, kind)',
  google_accounts: 'Connected Google account: email and scopes, no tokens',
  github_accounts: 'Connected GitHub account: username and scopes, no tokens',
  audit_log: 'Every change to time entries, tasks, projects and dependencies',
};

/** pm-export-YYYY-MM-DD (UTC): the folder inside the ZIP and the ZIP's name. */
export function buildFolderName(date: Date): string {
  return `pm-export-${date.toISOString().slice(0, 10)}`;
}

export function buildManifest(params: {
  userId: string;
  dateFrom: Date | null;
  dateTo: Date | null;
  includeEmbeddings: boolean;
  includeAudit: boolean;
  counts: Record<string, number>;
  truncated: string[];
}): ExportManifest {
  const notes = [
    'Timestamps are ISO 8601 in UTC. IDs are UUIDs unless the column says otherwise (e.g. githubRepoId, googleEventId).',
    'Field names are the app’s camelCase names; README.md lists how files reference each other.',
    'Attachments are pointers (driveFileId and metadata); the files themselves stay in Google Drive.',
    'Never included: OAuth access and refresh tokens, sign-in sessions, verification codes and auth account rows.',
  ];
  if (!params.includeEmbeddings) {
    notes.push(
      'Vector embeddings (tasks.descriptionEmbedding, drive_chunks.embedding) are left out. Export again with includeEmbeddings=true to include them.',
    );
  }
  if (!params.includeAudit) notes.push('The audit log was left out (includeAudit=false).');
  if (params.dateFrom ?? params.dateTo) {
    notes.push(
      'A date range applies to dated tables only (see README.md); rows in range may reference rows outside it.',
    );
  }
  if (params.truncated.length > 0) {
    notes.push(
      `Row cap reached, so these files are incomplete: ${params.truncated.join(', ')}. Narrow the date range and export again.`,
    );
  }

  return {
    schemaVersion: EXPORT_SCHEMA_VERSION,
    exportDate: new Date().toISOString(),
    userId: params.userId,
    dateFrom: params.dateFrom?.toISOString() ?? null,
    dateTo: params.dateTo?.toISOString() ?? null,
    includes: { embeddings: params.includeEmbeddings, audit: params.includeAudit },
    counts: params.counts,
    truncated: params.truncated,
    notes,
  };
}

export function buildReadme(manifest: ExportManifest): string {
  const range = manifest.dateFrom
    ? `${manifest.dateFrom} → ${manifest.dateTo ?? 'now'}`
    : manifest.dateTo
      ? `until ${manifest.dateTo}`
      : 'all time';
  const rows = (Object.keys(EXPORT_FILES) as (keyof typeof EXPORT_FILES)[])
    .filter((key) => key in manifest.counts)
    .map((key) => {
      const n = manifest.counts[key] ?? 0;
      const flag = manifest.truncated.includes(key) ? ' (incomplete: row cap)' : '';
      return `| \`${EXPORT_FILES[key]}\` | ${String(n)}${flag} | ${DESCRIPTIONS[key]} |`;
    })
    .join('\n');

  return `# Raoly data export

- Exported: ${manifest.exportDate}
- Schema version: ${manifest.schemaVersion}
- User: ${manifest.userId}
- Range: ${range}

Each \`.json\` file is an array of rows from one table (\`user.json\` is a
single object). \`manifest.json\` has the same counts and notes in a form a
program can read; check its \`schemaVersion\` before parsing.

## Files

| File | Rows | What it is |
| --- | --- | --- |
${rows}

## How files reference each other

- \`tasks.projectId\` → \`projects.id\`; \`tasks.parentTaskId\` → \`tasks.id\` (subtasks)
- \`time_entries.projectId\` → \`projects.id\`; \`time_entries.taskId\` → \`tasks.id\` (may be null)
- \`task_comments.taskId\`, \`task_activity.taskId\` → \`tasks.id\`
- \`task_dependencies.taskId\` (blocked) and \`.dependsOnTaskId\` (blocker) → \`tasks.id\`
- \`attachments\`: \`parentType\` is \`project\` or \`task\`, with \`projectId\` or \`taskId\`
- \`project_repos.projectId\` → \`projects.id\`; \`github_commits.repoId\`, \`github_pull_requests.repoId\` → \`project_repos.id\`
- \`project_health_snapshots.projectId\` → \`projects.id\`
- \`ai_chat_messages.sessionId\` → \`ai_chat_sessions.id\`
- \`drive_chunks.fileIndexId\` → \`drive_files_indexed.id\`
- \`audit_log.entity\` + \`entityId\`: the row that changed, with \`before\` and \`after\`

## Date range

When a range is set, it filters these tables by the column shown, and
leaves the rest whole: projects, tasks, comments, activity, AI chats and
messages (\`createdAt\`); time entries (\`startedAt\`); meeting notes and
briefs (\`eventStartAt\`); calendar events (\`startsAt\`); health snapshots
(\`snapshotAt\`); commits (\`committedAt\`); pull requests (\`createdAt\`);
emails (\`sentAt\`); audit log (\`createdAt\`). A time entry in range can
point at a task created before it, so not every reference resolves.

## Not in this export

- **OAuth tokens** (Google, GitHub) and **sign-in state** (sessions,
  verification codes, auth account rows): authentication, not your data.
- **Drive file contents**: only \`driveFileId\` and metadata. Fetch the files
  from Drive.
- **Vector embeddings**, unless the export was made with them.
- **Secrets and settings of the server** (API keys, environment).

## Reading it

\`\`\`js
const fs = require('node:fs');
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const projects = new Map(read('projects.json').map((p) => [p.id, p]));
for (const task of read('tasks.json')) {
  console.log(\`[\${projects.get(task.projectId)?.name ?? '?'}] \${task.title}\`);
}
\`\`\`
`;
}
