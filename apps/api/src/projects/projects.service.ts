import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  ApiError,
  CreateProjectInput,
  Project,
  ProjectFilter,
  ProjectList,
  UpdateProjectInput,
} from '@pm/shared';

import { ProjectsRepository } from './projects.repository';

@Injectable()
export class ProjectsService {
  constructor(private readonly repo: ProjectsRepository) {}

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

  create(userId: string, input: CreateProjectInput): Promise<Project> {
    return this.repo.create(userId, input);
  }

  async update(userId: string, projectId: string, input: UpdateProjectInput): Promise<Project> {
    return orNotFound(await this.repo.update(userId, projectId, input));
  }

  async archive(userId: string, projectId: string): Promise<Project> {
    return orNotFound(await this.repo.archive(userId, projectId));
  }

  async restore(userId: string, projectId: string): Promise<Project> {
    return orNotFound(await this.repo.restore(userId, projectId));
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
