import type { SchemaObject } from '@nestjs/swagger';
import {
  zAddDependencyInput,
  zAiStatus,
  zApiError,
  zAttachDriveFileInput,
  zAuditLogEntry,
  zAuditLogPage,
  zBlockTimeInput,
  zBlockTimeResult,
  zBulkTaskInput,
  zBulkTaskResult,
  zCalendarAttendee,
  zCalendarEvent,
  zCalendarEventList,
  zCalendarSyncResult,
  zCalendarSyncStatus,
  zChatCitation,
  zChatMessage,
  zChatSession,
  zChatSessionDetail,
  zChatSessionList,
  zCommitActivityResponse,
  zCreateChatSessionInput,
  zCreateProjectInput,
  zCreateSavedViewInput,
  zCreateTaskCommentInput,
  zCreateTaskInput,
  zCreateTimeEntryInput,
  zDashboardLayout,
  zDigestPreviewResponse,
  zDigestSettings,
  zDigestWeek,
  zDriveAttachment,
  zDriveAttachmentList,
  zDriveBrowseFile,
  zDriveBrowseResponse,
  zEmailSendResult,
  zGenerateMeetingBriefInput,
  zGithubActivityItem,
  zGithubCommit,
  zGithubConnectInput,
  zGithubConnectionStatus,
  zGithubHeatmapDay,
  zGithubLinkRepoInput,
  zGithubOverview,
  zGithubOverviewRepo,
  zGithubPullRequest,
  zGithubReposResponse,
  zGithubRepoSummary,
  zGoogleConnectionStatus,
  zGoogleConnectStart,
  zGoogleConnectStartResponse,
  zHealthCheck,
  zHealthComponent,
  zHealthDeep,
  zHealthSnapshot,
  zIntegrationStatus,
  zJobStatus,
  zLinkedRepo,
  zLinkedRepoList,
  zMeetingAttendee,
  zMeetingBrief,
  zMeetingBriefDoc,
  zMeetingBriefLookup,
  zMeetingBriefTask,
  zMeetingPrep,
  zParsedTask,
  zParseTaskInput,
  zProject,
  zProjectGithubView,
  zProjectHealth,
  zProjectHealthSummary,
  zProjectHealthSummaryItem,
  zProjectHealthWithHistory,
  zProjectList,
  zPullRequestDetail,
  zPutDashboardLayoutInput,
  zRagFailedFile,
  zRagReindexInput,
  zRagSearchChunk,
  zRagSearchQuery,
  zRagSearchResult,
  zRagStatus,
  zRelatedTask,
  zReorderTasksInput,
  zReorderTasksResult,
  zSavedView,
  zSavedViewList,
  zSearchResponse,
  zSendChatMessageInput,
  zSendTestEmailInput,
  zStartTimerInput,
  zStopTimerInput,
  zSyncAllResult,
  zSyncCalendarInput,
  zSyncTaskResult,
  zSystemStatus,
  zTask,
  zTaskActivity,
  zTaskComment,
  zTaskDependenciesResponse,
  zTaskDepSummary,
  zTaskList,
  zTaskTimeline,
  zTaskTree,
  zTaskTreeNode,
  zTimeEntry,
  zTimeEntryList,
  zTimeEntrySummary,
  zTimeEntrySummaryBucket,
  zTimeHeatmapResponse,
  zTimelineItem,
  zTimerStartResult,
  zTimerStatus,
  zUpcomingMeeting,
  zUpcomingMeetingsResponse,
  zUpdateBlockTimeInput,
  zUpdatePreferencesInput,
  zUpdateProjectInput,
  zUpdateSavedViewInput,
  zUpdateTaskCommentInput,
  zUpdateTaskInput,
  zUpdateTimeEntryInput,
  zUpsertMeetingNotesInput,
  zUserCalendar,
  zUserCalendarList,
  zUserPreferences,
} from '@pm/shared';
import { z } from 'zod';

/**
 * The `@pm/shared` Zod schemas that appear in the OpenAPI document as named
 * models (`components.schemas`). Responses are described by their output type;
 * request bodies by their input type, so fields with defaults are optional.
 *
 * Zod stays the only definition: nothing here is hand-written, and
 * `@pm/shared` knows nothing about Swagger.
 */
const responseModels = z.registry<{ id: string }>();
responseModels.add(zProject, { id: 'Project' });
responseModels.add(zProjectList, { id: 'ProjectList' });
responseModels.add(zTask, { id: 'Task' });
responseModels.add(zTaskList, { id: 'TaskList' });
responseModels.add(zTaskTreeNode, { id: 'TaskTreeNode' });
responseModels.add(zTaskTree, { id: 'TaskTree' });
responseModels.add(zTimeEntry, { id: 'TimeEntry' });
responseModels.add(zTimeEntryList, { id: 'TimeEntryList' });
responseModels.add(zTimeEntrySummaryBucket, { id: 'TimeEntrySummaryBucket' });
responseModels.add(zTimeEntrySummary, { id: 'TimeEntrySummary' });
responseModels.add(zTimerStatus, { id: 'TimerStatus' });
responseModels.add(zTimerStartResult, { id: 'TimerStartResult' });
responseModels.add(zAuditLogEntry, { id: 'AuditLogEntry' });
responseModels.add(zAuditLogPage, { id: 'AuditLogPage' });
responseModels.add(zGoogleConnectionStatus, { id: 'GoogleConnectionStatus' });
responseModels.add(zGoogleConnectStartResponse, { id: 'GoogleConnectStartResponse' });
responseModels.add(zSyncTaskResult, { id: 'SyncTaskResult' });
responseModels.add(zSyncAllResult, { id: 'SyncAllResult' });
responseModels.add(zCalendarAttendee, { id: 'CalendarAttendee' });
responseModels.add(zCalendarEvent, { id: 'CalendarEvent' });
responseModels.add(zUserCalendar, { id: 'UserCalendar' });
responseModels.add(zUserCalendarList, { id: 'UserCalendarList' });
responseModels.add(zCalendarEventList, { id: 'CalendarEventList' });
responseModels.add(zCalendarSyncResult, { id: 'CalendarSyncResult' });
responseModels.add(zCalendarSyncStatus, { id: 'CalendarSyncStatus' });
responseModels.add(zBlockTimeResult, { id: 'BlockTimeResult' });
responseModels.add(zDigestWeek, { id: 'DigestWeek' });
responseModels.add(zDigestPreviewResponse, { id: 'DigestPreviewResponse' });
responseModels.add(zDigestSettings, { id: 'DigestSettings' });
responseModels.add(zUserPreferences, { id: 'UserPreferences' });
responseModels.add(zDriveAttachment, { id: 'DriveAttachment' });
responseModels.add(zDriveAttachmentList, { id: 'DriveAttachmentList' });
responseModels.add(zDriveBrowseFile, { id: 'DriveBrowseFile' });
responseModels.add(zDriveBrowseResponse, { id: 'DriveBrowseResponse' });
responseModels.add(zEmailSendResult, { id: 'EmailSendResult' });
responseModels.add(zMeetingAttendee, { id: 'MeetingAttendee' });
responseModels.add(zRelatedTask, { id: 'RelatedTask' });
responseModels.add(zMeetingPrep, { id: 'MeetingPrep' });
responseModels.add(zUpcomingMeeting, { id: 'UpcomingMeeting' });
responseModels.add(zUpcomingMeetingsResponse, { id: 'UpcomingMeetingsResponse' });
responseModels.add(zRagSearchChunk, { id: 'RagSearchChunk' });
responseModels.add(zRagSearchResult, { id: 'RagSearchResult' });
responseModels.add(zRagFailedFile, { id: 'RagFailedFile' });
responseModels.add(zRagStatus, { id: 'RagStatus' });
responseModels.add(zGithubConnectionStatus, { id: 'GithubConnectionStatus' });
responseModels.add(zGithubRepoSummary, { id: 'GithubRepoSummary' });
responseModels.add(zGithubReposResponse, { id: 'GithubReposResponse' });
responseModels.add(zLinkedRepo, { id: 'LinkedRepo' });
responseModels.add(zLinkedRepoList, { id: 'LinkedRepoList' });
responseModels.add(zGithubCommit, { id: 'GithubCommit' });
responseModels.add(zGithubPullRequest, { id: 'GithubPullRequest' });
responseModels.add(zGithubHeatmapDay, { id: 'GithubHeatmapDay' });
responseModels.add(zProjectGithubView, { id: 'ProjectGithubView' });
responseModels.add(zPullRequestDetail, { id: 'PullRequestDetail' });
responseModels.add(zSearchResponse, { id: 'SearchResponse' });
responseModels.add(zGithubOverviewRepo, { id: 'GithubOverviewRepo' });
responseModels.add(zGithubActivityItem, { id: 'GithubActivityItem' });
responseModels.add(zGithubOverview, { id: 'GithubOverview' });
responseModels.add(zHealthComponent, { id: 'HealthComponent' });
responseModels.add(zProjectHealth, { id: 'ProjectHealth' });
responseModels.add(zHealthSnapshot, { id: 'HealthSnapshot' });
responseModels.add(zProjectHealthWithHistory, { id: 'ProjectHealthWithHistory' });
responseModels.add(zProjectHealthSummaryItem, { id: 'ProjectHealthSummaryItem' });
responseModels.add(zProjectHealthSummary, { id: 'ProjectHealthSummary' });
responseModels.add(zReorderTasksResult, { id: 'ReorderTasksResult' });
responseModels.add(zBulkTaskResult, { id: 'BulkTaskResult' });
responseModels.add(zTaskComment, { id: 'TaskComment' });
responseModels.add(zTaskActivity, { id: 'TaskActivity' });
responseModels.add(zTimelineItem, { id: 'TimelineItem' });
responseModels.add(zTaskTimeline, { id: 'TaskTimeline' });
responseModels.add(zTaskDepSummary, { id: 'TaskDepSummary' });
responseModels.add(zTaskDependenciesResponse, { id: 'TaskDependenciesResponse' });
responseModels.add(zCommitActivityResponse, { id: 'CommitActivityResponse' });
responseModels.add(zTimeHeatmapResponse, { id: 'TimeHeatmapResponse' });
responseModels.add(zSavedView, { id: 'SavedView' });
responseModels.add(zDashboardLayout, { id: 'DashboardLayout' });
responseModels.add(zSavedViewList, { id: 'SavedViewList' });
responseModels.add(zAiStatus, { id: 'AiStatus' });
responseModels.add(zHealthCheck, { id: 'HealthCheck' });
responseModels.add(zHealthDeep, { id: 'HealthDeep' });
responseModels.add(zJobStatus, { id: 'JobStatus' });
responseModels.add(zIntegrationStatus, { id: 'IntegrationStatus' });
responseModels.add(zSystemStatus, { id: 'SystemStatus' });
responseModels.add(zChatCitation, { id: 'ChatCitation' });
responseModels.add(zChatMessage, { id: 'ChatMessage' });
responseModels.add(zChatSession, { id: 'ChatSession' });
responseModels.add(zChatSessionDetail, { id: 'ChatSessionDetail' });
responseModels.add(zChatSessionList, { id: 'ChatSessionList' });
responseModels.add(zParsedTask, { id: 'ParsedTask' });
responseModels.add(zMeetingBriefDoc, { id: 'MeetingBriefDoc' });
responseModels.add(zMeetingBriefTask, { id: 'MeetingBriefTask' });
responseModels.add(zMeetingBrief, { id: 'MeetingBrief' });
responseModels.add(zMeetingBriefLookup, { id: 'MeetingBriefLookup' });
responseModels.add(zApiError, { id: 'ApiError' });

const inputModels = z.registry<{ id: string }>();
inputModels.add(zCreateProjectInput, { id: 'CreateProjectInput' });
inputModels.add(zUpdateProjectInput, { id: 'UpdateProjectInput' });
inputModels.add(zCreateTaskInput, { id: 'CreateTaskInput' });
inputModels.add(zUpdateTaskInput, { id: 'UpdateTaskInput' });
inputModels.add(zCreateTimeEntryInput, { id: 'CreateTimeEntryInput' });
inputModels.add(zUpdateTimeEntryInput, { id: 'UpdateTimeEntryInput' });
inputModels.add(zStartTimerInput, { id: 'StartTimerInput' });
inputModels.add(zStopTimerInput, { id: 'StopTimerInput' });
inputModels.add(zGoogleConnectStart, { id: 'GoogleConnectStart' });
inputModels.add(zSyncCalendarInput, { id: 'SyncCalendarInput' });
inputModels.add(zBlockTimeInput, { id: 'BlockTimeInput' });
inputModels.add(zUpdateBlockTimeInput, { id: 'UpdateBlockTimeInput' });
inputModels.add(zUpsertMeetingNotesInput, { id: 'UpsertMeetingNotesInput' });
inputModels.add(zSendTestEmailInput, { id: 'SendTestEmailInput' });
inputModels.add(zAttachDriveFileInput, { id: 'AttachDriveFileInput' });
inputModels.add(zUpdatePreferencesInput, { id: 'UpdatePreferencesInput' });
inputModels.add(zReorderTasksInput, { id: 'ReorderTasksInput' });
inputModels.add(zBulkTaskInput, { id: 'BulkTaskInput' });
inputModels.add(zCreateTaskCommentInput, { id: 'CreateTaskCommentInput' });
inputModels.add(zUpdateTaskCommentInput, { id: 'UpdateTaskCommentInput' });
inputModels.add(zAddDependencyInput, { id: 'AddDependencyInput' });
inputModels.add(zRagSearchQuery, { id: 'RagSearchQuery' });
inputModels.add(zRagReindexInput, { id: 'RagReindexInput' });
inputModels.add(zGithubConnectInput, { id: 'GithubConnectInput' });
inputModels.add(zGithubLinkRepoInput, { id: 'GithubLinkRepoInput' });
inputModels.add(zCreateSavedViewInput, { id: 'CreateSavedViewInput' });
inputModels.add(zCreateChatSessionInput, { id: 'CreateChatSessionInput' });
inputModels.add(zSendChatMessageInput, { id: 'SendChatMessageInput' });
inputModels.add(zParseTaskInput, { id: 'ParseTaskInput' });
inputModels.add(zGenerateMeetingBriefInput, { id: 'GenerateMeetingBriefInput' });
inputModels.add(zUpdateSavedViewInput, { id: 'UpdateSavedViewInput' });
inputModels.add(zPutDashboardLayoutInput, { id: 'PutDashboardLayoutInput' });

type Io = 'input' | 'output';

const ref = (id: string) => `#/components/schemas/${id}`;

const jsonSchemaOptions = (io: Io) =>
  ({ target: 'openapi-3.0', io, uri: ref, unrepresentable: 'throw' }) as const;

// Zod's JSON Schema types and Swagger's SchemaObject don't line up
// structurally, but with target 'openapi-3.0' the JSON is OpenAPI 3.0.
type Models = Record<string, SchemaObject>;

/** Every registered model, keyed by name, for `components.schemas`. */
export function openApiModels(): Models {
  return {
    ...(tidy(z.toJSONSchema(responseModels, jsonSchemaOptions('output')).schemas) as Models),
    ...(tidy(z.toJSONSchema(inputModels, jsonSchemaOptions('input')).schemas) as Models),
  };
}

/**
 * A `$ref` to the schema's model if it is registered, otherwise the schema
 * inlined. Throws for an unregistered object schema, so a new response or
 * body type gets a name instead of silently becoming an anonymous blob.
 */
export function schemaRef(schema: z.ZodType, io: Io): SchemaObject {
  const registry = io === 'output' ? responseModels : inputModels;
  const meta = registry.get(schema);
  if (meta) return { $ref: ref(meta.id) } as SchemaObject;
  if (schema instanceof z.ZodObject) {
    throw new Error(`Register this ${io} schema in common/swagger/models.ts`);
  }
  return toOpenApi(schema, io);
}

/** One schema converted inline (query params, path params). */
export function toOpenApi(schema: z.ZodType, io: Io): SchemaObject {
  return tidy(z.toJSONSchema(schema, jsonSchemaOptions(io))) as SchemaObject;
}

/**
 * Drops what OpenAPI 3.0 doesn't use or that only adds noise: `$id`/`$schema`,
 * Zod's long regexes where a `format` already says it (uuid, date-time), and
 * the ±MAX_SAFE_INTEGER bounds Zod puts on every integer.
 */
function tidy(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(tidy);
  if (value === null || typeof value !== 'object') return value;

  const out: Record<string, unknown> = {};
  const obj = value as Record<string, unknown>;
  for (const [key, child] of Object.entries(obj)) {
    if (key === '$id' || key === '$schema') continue;
    if (key === 'pattern' && (obj.format === 'uuid' || obj.format === 'date-time')) continue;
    if (key === 'maximum' && child === Number.MAX_SAFE_INTEGER) continue;
    if (key === 'minimum' && child === Number.MIN_SAFE_INTEGER) continue;
    out[key] = tidy(child);
  }
  return out;
}
