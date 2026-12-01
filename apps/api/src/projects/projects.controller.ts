import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type CreateProjectInput,
  type Project,
  type ProjectList,
  type UpdateProjectInput,
  zCreateProjectInput,
  zId,
  zPaginationQuery,
  zProject,
  zProjectFilter,
  zProjectList,
  zUpdateProjectInput,
} from '@pm/shared';
import type { z } from 'zod';

import { CurrentUser } from '../auth';
import { zodBody, zodParam, zodQuery } from '../common/pipes/zod-validation.pipe';
import {
  ApiErrorResponses,
  ApiUuidParam,
  ApiZodBody,
  ApiZodQuery,
  ApiZodResponse,
} from '../common/swagger';
import { ProjectsService } from './projects.service';

// Flat query string: ?page=1&pageSize=20&status=active&search=foo
const zListProjectsQuery = zPaginationQuery.extend(zProjectFilter.shape);
type ListProjectsQuery = z.infer<typeof zListProjectsQuery>;

@ApiTags('projects')
@ApiErrorResponses(401)
@Controller('projects')
export class ProjectsController {
  constructor(private readonly service: ProjectsService) {}

  @Get()
  @ApiOperation({ operationId: 'listProjects', summary: 'List projects (paginated)' })
  @ApiZodQuery(zListProjectsQuery)
  @ApiZodResponse({ status: 200, description: 'Paginated project list', schema: zProjectList })
  @ApiErrorResponses(400)
  list(
    @CurrentUser('id') userId: string,
    @Query(zodQuery(zListProjectsQuery)) query: ListProjectsQuery,
  ): Promise<ProjectList> {
    const { page, pageSize, status, search } = query;
    return this.service.list(userId, { status, search }, page, pageSize);
  }

  @Get(':id')
  @ApiOperation({ operationId: 'getProject', summary: 'Get a single project by ID' })
  @ApiUuidParam()
  @ApiZodResponse({ status: 200, description: 'The project', schema: zProject })
  @ApiErrorResponses(400, 404)
  get(@CurrentUser('id') userId: string, @Param('id', zodParam(zId)) id: string): Promise<Project> {
    return this.service.get(userId, id);
  }

  /** 201 Created. */
  @Post()
  @ApiOperation({ operationId: 'createProject', summary: 'Create a project' })
  @ApiZodBody(zCreateProjectInput)
  @ApiZodResponse({ status: 201, description: 'Created project', schema: zProject })
  @ApiErrorResponses(400)
  create(
    @CurrentUser('id') userId: string,
    @Body(zodBody(zCreateProjectInput)) input: CreateProjectInput,
  ): Promise<Project> {
    return this.service.create(userId, input);
  }

  @Patch(':id')
  @ApiOperation({ operationId: 'updateProject', summary: 'Update a project (partial)' })
  @ApiUuidParam()
  @ApiZodBody(zUpdateProjectInput)
  @ApiZodResponse({ status: 200, description: 'Updated project', schema: zProject })
  @ApiErrorResponses(400, 404)
  update(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
    @Body(zodBody(zUpdateProjectInput)) input: UpdateProjectInput,
  ): Promise<Project> {
    return this.service.update(userId, id, input);
  }

  /** Soft delete (archive). 404 if already archived. */
  @Delete(':id')
  @ApiOperation({
    operationId: 'archiveProject',
    summary: 'Archive a project (soft delete); 404 if already archived',
  })
  @ApiUuidParam()
  @ApiZodResponse({ status: 200, description: 'Archived project', schema: zProject })
  @ApiErrorResponses(400, 404)
  archive(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
  ): Promise<Project> {
    return this.service.archive(userId, id);
  }

  /** 404 unless the project is archived. */
  @Post(':id/restore')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'restoreProject',
    summary: 'Restore an archived project; 404 unless archived',
  })
  @ApiUuidParam()
  @ApiZodResponse({ status: 200, description: 'Restored project', schema: zProject })
  @ApiErrorResponses(400, 404)
  restore(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
  ): Promise<Project> {
    return this.service.restore(userId, id);
  }
}
