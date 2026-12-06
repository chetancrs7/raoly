import { z } from 'zod';

import { zId, zIsoDateTime } from '../common';
import { zTaskPriority } from '../enums/task';

/** Where the model runs: Gemini, or an OpenAI-compatible server (vLLM and friends). */
export const AI_PROVIDERS = ['google', 'vllm'] as const;
export const zAiProvider = z.enum(AI_PROVIDERS);
export type AiProvider = z.infer<typeof zAiProvider>;

/** GET /ai/status. */
export const zAiStatus = z.object({
  enabled: z.boolean(),
  /** Why it's off, e.g. "GEMINI_API_KEY isn't set"; null when on. */
  reason: z.string().nullable(),
  /** The model in use; null when off. */
  model: z.string().nullable(),
  /** The configured provider (also when off, so the reason makes sense). */
  provider: zAiProvider,
});
export type AiStatus = z.infer<typeof zAiStatus>;

// ── Chat ─────────────────────────────────────────────────────────────────

export const zChatRole = z.enum(['user', 'assistant']);
export type ChatRole = z.infer<typeof zChatRole>;

/** A passage from an attached Drive file the answer could draw on; [n] in the text is index n-1. */
export const zChatCitation = z.object({
  chunkId: zId,
  fileName: z.string(),
  driveFileId: z.string(),
  webViewLink: z.string().nullable(),
  chunkIndex: z.number().int().nonnegative(),
  score: z.number().min(0).max(1),
  /** The passage's first ~200 characters. */
  snippet: z.string(),
});
export type ChatCitation = z.infer<typeof zChatCitation>;

export const zChatMessage = z.object({
  id: zId,
  sessionId: zId,
  role: zChatRole,
  content: z.string(),
  citations: z.array(zChatCitation),
  /** True when the reply was cut short (an error, or the reader left). */
  interrupted: z.boolean(),
  createdAt: zIsoDateTime,
});
export type ChatMessage = z.infer<typeof zChatMessage>;

export const zChatSession = z.object({
  id: zId,
  title: z.string(),
  lastMessageAt: zIsoDateTime,
  messageCount: z.number().int().nonnegative(),
  createdAt: zIsoDateTime,
});
export type ChatSession = z.infer<typeof zChatSession>;

export const zChatSessionDetail = zChatSession.extend({ messages: z.array(zChatMessage) });
export type ChatSessionDetail = z.infer<typeof zChatSessionDetail>;

export const zChatSessionList = z.object({ items: z.array(zChatSession) });
export type ChatSessionList = z.infer<typeof zChatSessionList>;

/** POST /ai/chat/sessions. Without a title, the first message names it. */
export const zCreateChatSessionInput = z.strictObject({
  title: z.string().trim().min(1).max(120).optional(),
});
export type CreateChatSessionInput = z.infer<typeof zCreateChatSessionInput>;

export const CHAT_MESSAGE_MAX = 4000;

/** POST /ai/chat/sessions/:id/messages (the reply streams back as SSE). */
export const zSendChatMessageInput = z.strictObject({
  content: z.string().trim().min(1).max(CHAT_MESSAGE_MAX),
});
export type SendChatMessageInput = z.infer<typeof zSendChatMessageInput>;

/**
 * The reply stream's events (`event:` names), each with a JSON `data:` line:
 * - `question` first: your message as saved
 * - `citations`: the passages put in front of the model
 * - `tool` when the model looks something up, `text` deltas as they arrive
 * - `error` if generation failed (the partial reply is still saved)
 * - `done` last, with the saved message
 */
export const zChatStreamQuestion = z.object({ message: zChatMessage });
export const zChatStreamCitations = z.object({ citations: z.array(zChatCitation) });
export const zChatStreamText = z.object({ delta: z.string() });
/** The model is looking something up (a read-only tool). */
export const zChatStreamTool = z.object({ name: z.enum(['getOverdueTasks', 'searchTasks']) });
export const zChatStreamError = z.object({ message: z.string() });
export const zChatStreamDone = z.object({ message: zChatMessage, title: z.string() });

// ── Plain-English tasks ──────────────────────────────────────────────────

/** POST /ai/parse-task: nothing is written; the client creates the task after review. */
export const zParseTaskInput = z.strictObject({
  text: z.string().trim().min(3).max(500),
});
export type ParseTaskInput = z.infer<typeof zParseTaskInput>;

export const zParsedTask = z.object({
  title: z.string(),
  description: z.string().nullable(),
  /** One of your projects, or null when none fits. */
  projectId: zId.nullable(),
  projectName: z.string().nullable(),
  dueAt: zIsoDateTime.nullable(),
  priority: zTaskPriority.nullable(),
  estimatedMinutes: z.number().int().positive().nullable(),
  /** 0–1: how sure the model is. */
  confidence: z.number().min(0).max(1),
  /** One sentence on how it read the request. */
  rationale: z.string(),
});
export type ParsedTask = z.infer<typeof zParsedTask>;
