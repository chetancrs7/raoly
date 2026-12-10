import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { type SearchQuery, type SearchResponse, zSearchQuery, zSearchResponse } from '@pm/shared';

import { CurrentUser } from '../auth';
import { zodQuery } from '../common/pipes/zod-validation.pipe';
import { ApiErrorResponses, ApiZodQuery, ApiZodResponse } from '../common/swagger';
import { SearchService } from './search.service';

@ApiTags('search')
@ApiErrorResponses(401)
@Controller('search')
export class SearchController {
  constructor(private readonly service: SearchService) {}

  /** `limit` is per group. Documents are empty when semantic search is off. */
  @Get()
  @ApiOperation({
    operationId: 'getSearch',
    summary: 'Search your tasks, projects, attached documents and AI chats at once',
  })
  @ApiZodQuery(zSearchQuery)
  @ApiZodResponse({ status: 200, description: 'Results, grouped', schema: zSearchResponse })
  @ApiErrorResponses(400)
  search(
    @CurrentUser('id') userId: string,
    @Query(zodQuery(zSearchQuery)) query: SearchQuery,
  ): Promise<SearchResponse> {
    return this.service.search(userId, query.q, query.limit);
  }
}
