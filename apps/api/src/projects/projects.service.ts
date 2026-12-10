import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  ApiError,
  CreateProjectInput,
  Project,
  ProjectFilter,
  ProjectList,
  SearchProjectResult,
  UpdateProjectInput,
} from '@pm/shared';

import { AuditService } from '../audit';
import { ProjectsRepository } from './projects.repository';

@Injectable()
export class ProjectsService {
  constructor(
    private readonly repo: ProjectsRepository,
    private readonly audit: AuditService,
  ) {}

  /** Your projects whose name contains `query`, for the command palette. */
  search(userId: string, query: string, limit: number): Promise<SearchProjectResult[]> {
    return this.repo.search(userId, query, limit);
  }

  async list(
    userId: string,
    filter: ProjectFilter,
    page: number,
    pageSize: number,
  ): Promise<ProjectList> {
    const { items, total } = await this.repo.list(userId, filter, page, pageSize);
    return { items, page, pageSize, total, totalPages: Math.ceil(total / pageSize) };
  }

  /** 404 for both "missing" and "another user's" — never reveal that it exists. */
  async get(userId: string, projectId: string): Promise<Project> {
    return orNotFound(await this.repo.findById(userId, projectId));
  }

  async create(userId: string, input: CreateProjectInput): Promise<Project> {
    const project = await this.repo.create(userId, input);
    this.record(userId, 'create', null, project);
    return project;
  }

  async update(userId: string, projectId: string, input: UpdateProjectInput): Promise<Project> {
    const before = await this.repo.findById(userId, projectId);
    const after = orNotFound(before && (await this.repo.update(userId, projectId, input)));
    this.record(userId, 'update', before, after);
    return after;
  }

  /** An `update` in the audit log: status active → archived. */
  async archive(userId: string, projectId: string): Promise<Project> {
    const before = await this.repo.findById(userId, projectId);
    const after = orNotFound(before && (await this.repo.archive(userId, projectId)));
    this.record(userId, 'update', before, after);
    return after;
  }

  /** An `update` in the audit log: status archived → active. */
  async restore(userId: string, projectId: string): Promise<Project> {
    const before = await this.repo.findById(userId, projectId);
    const after = orNotFound(before && (await this.repo.restore(userId, projectId)));
    this.record(userId, 'update', before, after);
    return after;
  }

  private record(
    userId: string,
    action: 'create' | 'update',
    before: Project | null,
    after: Project,
  ): void {
    this.audit.record({
      userId,
      entity: 'project',
      entityId: after.id,
      action,
      before,
      after,
      context: { primaryLabel: after.name, secondaryLabel: null },
    });
  }
}

function orNotFound(project: Project | null): Project {
  if (!project) {
    throw new NotFoundException({
      error: { code: 'NOT_FOUND', message: 'Project not found' },
    } satisfies ApiError);
  }
  return project;
}
