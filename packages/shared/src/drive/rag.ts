import { z } from 'zod';

import { zId, zIsoDateTime } from '../common';
import { zDriveId } from './schemas';

/**
 * Drive RAG: semantic search over the text of Drive files you've attached to
 * projects and tasks. Only your own attached files are indexed or searched.
 */

/** Where an indexed file stands. `indexed` with 0 chunks = nothing to read (an image, say). */
export const zRagFileStatus = z.enum(['pending', 'indexing', 'indexed', 'failed']);
export type RagFileStatus = z.infer<typeof zRagFileStatus>;

export const zRagSearchQuery = z.object({
  query: z.string().trim().min(1).max(500),
  limit: z.coerce.number().int().min(1).max(20).default(8),
  /** Only this file's passages. */
  driveFileId: zDriveId.optional(),
  /** Cosine similarity, 0–1. */
  minScore: z.coerce.number().min(0).max(1).default(0.5),
});
export type RagSearchQuery = z.infer<typeof zRagSearchQuery>;

export const zRagSearchChunk = z.object({
  chunkId: zId,
  content: z.string(),
  /** Cosine similarity: 1 = the same meaning. */
  score: z.number().min(0).max(1),
  driveFileId: z.string(),
  fileName: z.string(),
  mimeType: z.string(),
  webViewLink: z.string().nullable(),
  chunkIndex: z.number().int().nonnegative(),
});
export type RagSearchChunk = z.infer<typeof zRagSearchChunk>;

export const zRagSearchResult = z.object({
  chunks: z.array(zRagSearchChunk),
  query: z.string(),
  /** Milliseconds, embedding the query included. */
  took: z.number().int().nonnegative(),
});
export type RagSearchResult = z.infer<typeof zRagSearchResult>;

export const zRagReindexInput = z.object({
  driveFileId: zDriveId,
});
export type RagReindexInput = z.infer<typeof zRagReindexInput>;

export const zRagFailedFile = z.object({
  driveFileId: z.string(),
  name: z.string(),
  error: z.string().nullable(),
  /** When it last failed. */
  at: zIsoDateTime.nullable(),
});
export type RagFailedFile = z.infer<typeof zRagFailedFile>;

export const zRagStatus = z.object({
  /** GEMINI_API_KEY is set on the server. */
  enabled: z.boolean(),
  indexedFileCount: z.number().int().nonnegative(),
  /** Waiting or being read right now. */
  pendingFileCount: z.number().int().nonnegative(),
  totalChunkCount: z.number().int().nonnegative(),
  lastIndexedAt: zIsoDateTime.nullable(),
  failedFiles: z.array(zRagFailedFile),
});
export type RagStatus = z.infer<typeof zRagStatus>;
