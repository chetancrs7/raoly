import { z } from 'zod';

import { zId, zIsoDateTime } from '../common';
import { zProjectStatus } from '../enums/project';
import { zTaskPriority, zTaskStatus } from '../enums/task';

/**
 * GET /search: the command palette's one query. Matching is a
 * case-insensitive substring (no fuzzy matching); `limit` is per group, as
 * the palette shows a handful of each.
 */
export const zSearchQuery = z.object({
  q: z.string().trim().min(2, 'Query must be at least 2 characters').max(200),
  limit: z.coerce.number().int().min(1).max(20).default(5),
});
export type SearchQuery = z.infer<typeof zSearchQuery>;

export const zSearchTaskResult = z.object({
  id: zId,
  title: z.string(),
  status: zTaskStatus,
  priority: zTaskPriority,
  projectId: zId,
  projectName: z.string(),
});
export type SearchTaskResult = z.infer<typeof zSearchTaskResult>;

export const zSearchProjectResult = z.object({
  id: zId,
  name: z.string(),
  color: z.string().nullable(),
  status: zProjectStatus,
});
export type SearchProjectResult = z.infer<typeof zSearchProjectResult>;

export const zSearchDocumentResult = z.object({
  chunkId: zId,
  driveFileId: z.string(),
  fileName: z.string(),
  /** The passage's first 200 characters, whitespace collapsed. */
  snippet: z.string(),
  /** Cosine similarity, 0–1. */
  score: z.number().min(0).max(1),
  /** The file in Google Drive, when Drive gave one. */
  webViewLink: z.string().nullable(),
});
export type SearchDocumentResult = z.infer<typeof zSearchDocumentResult>;

export const zSearchChatResult = z.object({
  id: zId,
  title: z.string(),
  lastMessageAt: zIsoDateTime,
});
export type SearchChatResult = z.infer<typeof zSearchChatResult>;

export const zSearchResponse = z.object({
  q: z.string(),
  /** Title or description, most recently updated first. */
  tasks: z.array(zSearchTaskResult),
  /** Name, most recently updated first. */
  projects: z.array(zSearchProjectResult),
  /** Attached Drive files by meaning (score ≥ 0.5); empty when semantic search is off or fails. */
  documents: z.array(zSearchDocumentResult),
  /** Title, most recent conversation first. */
  chatSessions: z.array(zSearchChatResult),
});
export type SearchResponse = z.infer<typeof zSearchResponse>;
