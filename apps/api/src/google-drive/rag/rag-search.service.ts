import { HttpException, HttpStatus, Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { ApiError, RagSearchQuery, RagSearchResult, RagStatus } from '@pm/shared';

import { EmbeddingError, EmbeddingService } from './embedding.service';
import { RagRepository } from './rag.repository';

const apiError = (code: ApiError['error']['code'], message: string): ApiError => ({
  error: { code, message },
});

export const ragDisabled = () =>
  new ServiceUnavailableException(
    apiError('INTERNAL', 'Semantic search is off on this server: GEMINI_API_KEY isn’t set.'),
  );

/** Searching your attached files' passages, and where indexing stands. */
@Injectable()
export class RagSearchService {
  constructor(
    private readonly embedder: EmbeddingService,
    private readonly repo: RagRepository,
  ) {}

  /** Whether semantic search is on (GEMINI_API_KEY set). */
  enabled(): boolean {
    return this.embedder.isEnabled();
  }

  /** 503 when RAG is off; 502 if Gemini fails (429 if it's rate limiting). */
  async search(userId: string, q: RagSearchQuery): Promise<RagSearchResult> {
    if (!this.embedder.isEnabled()) throw ragDisabled();
    const t0 = Date.now();
    await this.repo.pruneDetached(userId);
    let queryEmbedding: number[];
    try {
      queryEmbedding = await this.embedder.embedOne(q.query, 'query');
    } catch (err) {
      if (!(err instanceof EmbeddingError)) throw err;
      if (err.status === 429) {
        throw new HttpException(
          apiError('RATE_LIMITED', 'Gemini is rate limiting searches. Try again in a minute.'),
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      throw new HttpException(apiError('INTERNAL', err.message), HttpStatus.BAD_GATEWAY);
    }
    const chunks = await this.repo.search({
      userId,
      queryEmbedding,
      limit: q.limit,
      minScore: q.minScore,
      driveFileId: q.driveFileId,
    });
    return { chunks, query: q.query, took: Date.now() - t0 };
  }

  async status(userId: string): Promise<RagStatus> {
    await this.repo.pruneDetached(userId);
    return { enabled: this.embedder.isEnabled(), ...(await this.repo.status(userId)) };
  }
}
