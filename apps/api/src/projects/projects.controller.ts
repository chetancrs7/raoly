import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import {
  type CreateProjectInput,
  type Project,
  type ProjectList,
  type UpdateProjectInput,
  zCreateProjectInput,
  zId,
  zPaginationQuery,
  zProjectFilter,
  zUpdateProjectInput,
} from '@pm/shared';
import type { z } from 'zod';

import { CurrentUser } from '../auth';
import { zodBody, zodParam, zodQuery } from '../common/pipes/zod-validation.pipe';
import { ProjectsService } from './projects.service';

// Flat query string: ?page=1&pageSize=20&status=active&search=foo
const zListProjectsQuery = zPaginationQuery.extend(zProjectFilter.shape);
type ListProjectsQuery = z.infer<typeof zListProjectsQuery>;

@Controller('projects')
export class ProjectsController {
  constructor(private readonly service: ProjectsService) {}

  @Get()
  list(
    @CurrentUser('id') userId: string,
    @Query(zodQuery(zListProjectsQuery)) query: ListProjectsQuery,
  ): Promise<ProjectList> {
    const { page, pageSize, status, search } = query;
    return this.service.list(userId, { status, search }, page, pageSize);
  }

  @Get(':id')
  get(@CurrentUser('id') userId: string, @Param('id', zodParam(zId)) id: string): Promise<Project> {
    return this.service.get(userId, id);
  }

  /** 201 Created. */
  @Post()
  create(
    @CurrentUser('id') userId: string,
    @Body(zodBody(zCreateProjectInput)) input: CreateProjectInput,
  ): Promise<Project> {
    return this.service.create(userId, input);
  }

  @Patch(':id')
  update(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
    @Body(zodBody(zUpdateProjectInput)) input: UpdateProjectInput,
  ): Promise<Project> {
    return this.service.update(userId, id, input);
  }

  /** Soft delete (archive). 404 if already archived. */
  @Delete(':id')
  archive(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
  ): Promise<Project> {
    return this.service.archive(userId, id);
  }

  /** 404 unless the project is archived. */
  @Post(':id/restore')
  @HttpCode(200)
  restore(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
  ): Promise<Project> {
    return this.service.restore(userId, id);
  }
}
