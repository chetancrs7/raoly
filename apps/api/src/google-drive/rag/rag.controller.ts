import { Body, Controller, Get, HttpCode, NotFoundException, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type ApiError,
  type RagReindexInput,
  type RagSearchQuery,
  type RagSearchResult,
  type RagStatus,
  zRagReindexInput,
  zRagSearchQuery,
  zRagSearchResult,
  zRagStatus,
} from '@pm/shared';

import { CurrentUser } from '../../auth';
import { zodBody } from '../../common/pipes/zod-validation.pipe';
import { ApiErrorResponses, ApiZodBody, ApiZodResponse } from '../../common/swagger';
import { EmbeddingService } from './embedding.service';
import { RagRepository } from './rag.repository';
import { RagIndexQueue } from './rag-index.queue';
import { ragDisabled, RagSearchService } from './rag-search.service';

/** Semantic search over the Drive files you've attached to projects and tasks. */
@ApiTags('drive')
@ApiErrorResponses(401)
@Controller('drive/rag')
export class RagController {
  constructor(
    private readonly search: RagSearchService,
    private readonly queue: RagIndexQueue,
    private readonly repo: RagRepository,
    private readonly embedder: EmbeddingService,
  ) {}

  /** Works with RAG off too (`enabled: false`). */
  @Get('status')
  @ApiOperation({
    operationId: 'getDriveRagStatus',
    summary: 'Whether search is on, and how indexing your attached files stands',
  })
  @ApiZodResponse({ status: 200, description: 'Your index', schema: zRagStatus })
  status(@CurrentUser('id') userId: string): Promise<RagStatus> {
    return this.search.status(userId);
  }

  /** 503 when GEMINI_API_KEY isn't set; 502/429 when Gemini fails or rate limits. */
  @Post('search')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'searchDriveRag',
    summary: 'Passages from your attached Drive files closest in meaning to a query',
  })
  @ApiZodBody(zRagSearchQuery)
  @ApiZodResponse({ status: 200, description: 'Best first', schema: zRagSearchResult })
  @ApiErrorResponses(400, 429, 502, 503)
  searchFiles(
    @CurrentUser('id') userId: string,
    @Body(zodBody(zRagSearchQuery)) q: RagSearchQuery,
  ): Promise<RagSearchResult> {
    return this.search.search(userId, q);
  }

  /**
   * Reads the file again (after you've edited it in Drive, or after it
   * failed). 404 unless it's attached to one of your projects or tasks; 503
   * when RAG is off.
   */
  @Post('reindex')
  @HttpCode(202)
  @ApiOperation({
    operationId: 'reindexDriveFile',
    summary: 'Queue an attached Drive file to be read again',
  })
  @ApiZodBody(zRagReindexInput)
  @ApiZodResponse({ status: 202, description: 'Queued' })
  @ApiErrorResponses(400, 404, 503)
  async reindex(
    @CurrentUser('id') userId: string,
    @Body(zodBody(zRagReindexInput)) body: RagReindexInput,
  ): Promise<void> {
    if (!this.embedder.isEnabled()) throw ragDisabled();
    if (!(await this.repo.isAttached(userId, body.driveFileId))) {
      throw new NotFoundException({
        error: {
          code: 'NOT_FOUND',
          message: 'That file isn’t attached to any of your projects or tasks',
        },
      } satisfies ApiError);
    }
    await this.queue.enqueue(userId, body.driveFileId);
  }
}
