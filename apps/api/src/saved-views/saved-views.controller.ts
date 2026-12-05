import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type CreateSavedViewInput,
  type SavedView,
  type SavedViewList,
  type SavedViewListQuery,
  type UpdateSavedViewInput,
  zCreateSavedViewInput,
  zId,
  zSavedView,
  zSavedViewList,
  zSavedViewListQuery,
  zUpdateSavedViewInput,
} from '@pm/shared';

import { CurrentUser } from '../auth';
import { zodBody, zodParam, zodQuery } from '../common/pipes/zod-validation.pipe';
import {
  ApiErrorResponses,
  ApiUuidParam,
  ApiZodBody,
  ApiZodQuery,
  ApiZodResponse,
} from '../common/swagger';
import { SavedViewsService } from './saved-views.service';

@ApiTags('saved-views')
@ApiErrorResponses(401)
@Controller('saved-views')
export class SavedViewsController {
  constructor(private readonly service: SavedViewsService) {}

  @Get()
  @ApiOperation({ operationId: 'listSavedViews', summary: 'Your saved views, for one page or all' })
  @ApiZodQuery(zSavedViewListQuery)
  @ApiZodResponse({ status: 200, description: 'Saved views', schema: zSavedViewList })
  @ApiErrorResponses(400)
  list(
    @CurrentUser('id') userId: string,
    @Query(zodQuery(zSavedViewListQuery)) query: SavedViewListQuery,
  ): Promise<SavedViewList> {
    return this.service.list(userId, query.route);
  }

  @Post()
  @HttpCode(201)
  @ApiOperation({ operationId: 'createSavedView', summary: 'Save the current filters as a view' })
  @ApiZodBody(zCreateSavedViewInput)
  @ApiZodResponse({ status: 201, description: 'Created view', schema: zSavedView })
  @ApiErrorResponses(400, 409)
  create(
    @CurrentUser('id') userId: string,
    @Body(zodBody(zCreateSavedViewInput)) input: CreateSavedViewInput,
  ): Promise<SavedView> {
    return this.service.create(userId, input);
  }

  @Patch(':id')
  @ApiOperation({
    operationId: 'updateSavedView',
    summary: 'Rename, pin or unpin, or change the filters of a view',
  })
  @ApiUuidParam()
  @ApiZodBody(zUpdateSavedViewInput)
  @ApiZodResponse({ status: 200, description: 'Updated view', schema: zSavedView })
  @ApiErrorResponses(400, 404, 409)
  update(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
    @Body(zodBody(zUpdateSavedViewInput)) input: UpdateSavedViewInput,
  ): Promise<SavedView> {
    return this.service.update(userId, id, input);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ operationId: 'deleteSavedView', summary: 'Delete a view' })
  @ApiUuidParam()
  @ApiZodResponse({ status: 204, description: 'Deleted' })
  @ApiErrorResponses(400, 404)
  async delete(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
  ): Promise<void> {
    await this.service.delete(userId, id);
  }
}
