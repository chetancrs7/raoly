import { Injectable, Logger } from '@nestjs/common';
import type { ChatCitation } from '@pm/shared';

import { RagSearchService } from '../google-drive/rag/rag-search.service';
import { formatIn } from '../weekly-digest/zoned-time';

export interface PreparedChat {
  system: string;
  /** The passages in the prompt, in source-number order ([1] is the first). */
  citations: ChatCitation[];
}

/** Passages put in front of the model per message, and how close they must be. */
const PASSAGES = 5;
const MIN_SCORE = 0.5;

/**
 * The system prompt for one reply: the rules, today's date in the user's
 * zone, and the attached-file passages closest to the question (retrieved
 * before generating, so answers are grounded whether or not the model would
 * have thought to search). Retrieval is best-effort: with RAG off or failing,
 * the chat goes on without document context.
 */
@Injectable()
export class ChatPromptService {
  private readonly logger = new Logger(ChatPromptService.name);

  constructor(private readonly rag: RagSearchService) {}

  async prepare(userId: string, question: string, timeZone: string): Promise<PreparedChat> {
    let citations: ChatCitation[] = [];
    try {
      const { chunks } = await this.rag.search(userId, {
        query: question.slice(0, 500),
        limit: PASSAGES,
        minScore: MIN_SCORE,
      });
      citations = chunks.map((c) => ({
        chunkId: c.chunkId,
        fileName: c.fileName,
        driveFileId: c.driveFileId,
        webViewLink: c.webViewLink,
        chunkIndex: c.chunkIndex,
        score: c.score,
        snippet: c.content.slice(0, 200),
      }));
    } catch (err) {
      this.logger.warn(
        `No document context: ${err instanceof Error ? err.message : String(err)}`.slice(0, 300),
      );
    }

    const sources = citations.length
      ? citations.map((c, i) => `[${String(i + 1)}] ${c.fileName}\n${c.snippet}`).join('\n\n')
      : '(No passages from the user’s attached files match this question.)';
    const today = formatIn(new Date(), timeZone, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    const system = `You are the assistant inside Raoly, a personal project management app.
You help the user with their projects, tasks and the Google Drive files they attached.
Today is ${today} (${timeZone}).

Passages from the user's attached files, numbered:
${sources}

Rules:
- When you use a passage, cite it inline by number, like [1] or [2]. Cite only the numbers above.
- For questions about the user's tasks, call the tools (getOverdueTasks, searchTasks); never guess task titles, projects or dates.
- You can only read. If asked to create, change or delete something, say how to do it in the app instead.
- If the passages and tools don't answer it, say so plainly; don't invent document content.
- Be concise: two short paragraphs at most unless asked for more.
- Plain text only: no markdown headings, tables or bold.`;

    return { system, citations };
  }
}
