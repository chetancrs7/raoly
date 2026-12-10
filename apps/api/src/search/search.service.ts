import { Injectable, Logger } from '@nestjs/common';
import type { SearchDocumentResult, SearchResponse } from '@pm/shared';

import { ChatRepository } from '../ai/chat.repository';
import { RagSearchService } from '../google-drive/rag/rag-search.service';
import { ProjectsService } from '../projects';
import { TasksService } from '../tasks';

/** Semantic matches below this cosine similarity are left out (as on /search). */
const DOC_MIN_SCORE = 0.5;
const SNIPPET_LENGTH = 200;

/**
 * The command palette's search: your tasks, projects and AI chats by text,
 * and your attached Drive files by meaning, all at once.
 */
@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);

  constructor(
    private readonly tasks: TasksService,
    private readonly projects: ProjectsService,
    private readonly chats: ChatRepository,
    private readonly rag: RagSearchService,
  ) {}

  async search(userId: string, q: string, limit: number): Promise<SearchResponse> {
    const [tasks, projects, chats, documents] = await Promise.all([
      this.tasks.search(userId, q, limit),
      this.projects.search(userId, q, limit),
      this.chats.searchSessions(userId, q, limit),
      this.documents(userId, q, limit),
    ]);
    return {
      q,
      tasks,
      projects,
      documents,
      chatSessions: chats.map((c) => ({
        id: c.id,
        title: c.title,
        lastMessageAt: c.lastMessageAt,
      })),
    };
  }

  /**
   * Nothing when semantic search is off (checked first, so the palette's
   * every keystroke doesn't log a warning). A Gemini failure is logged and
   * the other groups still come back.
   */
  private async documents(
    userId: string,
    q: string,
    limit: number,
  ): Promise<SearchDocumentResult[]> {
    if (!this.rag.enabled()) return [];
    try {
      const { chunks } = await this.rag.search(userId, {
        query: q,
        limit,
        minScore: DOC_MIN_SCORE,
      });
      return chunks.map((c) => ({
        chunkId: c.chunkId,
        driveFileId: c.driveFileId,
        fileName: c.fileName,
        snippet: c.content.replace(/\s+/g, ' ').trim().slice(0, SNIPPET_LENGTH),
        score: c.score,
        webViewLink: c.webViewLink,
      }));
    } catch (err) {
      this.logger.warn(
        `Document search failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      return [];
    }
  }
}
