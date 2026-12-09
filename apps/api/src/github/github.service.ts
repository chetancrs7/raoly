import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  GithubConnectionStatus,
  GithubOverview,
  GithubRepoSummary,
  LinkedRepo,
  ProjectGithubView,
  PullRequestDetail,
} from '@pm/shared';

import { ProjectsService } from '../projects';
import { TasksService } from '../tasks';
import { UserTimeZoneService } from '../time-zone';
import { GithubRepository, toLinkedRepo } from './github.repository';
import { GithubAccountsRepository, toStatus } from './github-accounts.repository';
import { GithubApiService } from './github-api.service';
import { apiError, githubStatus, notConnected, toHttp } from './github-errors';
import { GithubSyncQueue } from './github-sync.queue';

/**
 * Connecting a token, linking repos to projects, and reading what's been
 * synced. Every project route checks the project is yours first (404).
 * Reading synced data needs no GitHub call, so it works while GitHub is down
 * or disconnected; linking and Sync now need the token (403 without).
 */
@Injectable()
export class GithubService {
  constructor(
    private readonly accounts: GithubAccountsRepository,
    private readonly api: GithubApiService,
    private readonly repo: GithubRepository,
    private readonly queue: GithubSyncQueue,
    private readonly projects: ProjectsService,
    private readonly zones: UserTimeZoneService,
    private readonly tasks: TasksService,
  ) {}

  async status(userId: string): Promise<GithubConnectionStatus> {
    return toStatus(await this.accounts.findByUserId(userId));
  }

  /** Checks the token with GitHub (400 if refused), saves it, and syncs your linked repos. */
  async connect(userId: string, token: string): Promise<GithubConnectionStatus> {
    const who = await this.api.identify(token);
    const row = await this.accounts.upsert(userId, token, who);
    await this.queue.syncRepos(await this.repo.userLinkIds(userId));
    return toStatus(row);
  }

  /** Forgets the token. It stays valid at GitHub until you revoke it there. */
  async disconnect(userId: string): Promise<void> {
    await this.accounts.delete(userId);
  }

  repos(userId: string): Promise<GithubRepoSummary[]> {
    return this.api.listUserRepos(userId);
  }

  async overview(userId: string): Promise<GithubOverview> {
    return this.repo.overview(userId, await this.zones.get(userId));
  }

  async links(userId: string, projectId: string): Promise<LinkedRepo[]> {
    await this.projects.get(userId, projectId);
    return (await this.repo.links(projectId)).map(toLinkedRepo);
  }

  /**
   * Links a repo your token can read, by its GitHub id (the name is taken
   * from GitHub, not the client), and syncs it right away. 404 if GitHub
   * doesn't show it to you; 409 if it's already linked here.
   */
  async link(userId: string, projectId: string, githubRepoId: string): Promise<LinkedRepo> {
    await this.projects.get(userId, projectId);
    const client = await this.api.client(userId);
    let found;
    try {
      found = await this.api.repoById(client, githubRepoId);
    } catch (err) {
      throw toHttp(err);
    }
    if (!found) {
      throw new NotFoundException(
        apiError('NOT_FOUND', 'That repository doesn’t exist, or your token can’t see it'),
      );
    }
    const row = await this.repo.link(projectId, found.id, found.fullName);
    if (!row) {
      throw new ConflictException(
        apiError('CONFLICT', `${found.fullName} is already linked to this project`),
      );
    }
    await this.queue.syncRepos([row.id]);
    return toLinkedRepo(row);
  }

  /** Its synced commits and pull requests go too. 404 if it isn't linked to this project. */
  async unlink(userId: string, projectId: string, linkId: string): Promise<void> {
    await this.projects.get(userId, projectId);
    if (!(await this.repo.unlink(projectId, linkId))) {
      throw new NotFoundException(apiError('NOT_FOUND', 'That repository isn’t linked here'));
    }
  }

  async projectView(userId: string, projectId: string): Promise<ProjectGithubView> {
    await this.projects.get(userId, projectId);
    return this.repo.projectView(projectId, await this.zones.get(userId));
  }

  /**
   * One pull request of a repo linked to this project, fetched from GitHub
   * now, with your tasks (any project) that mention it. 404 if the project
   * isn't yours, the repo isn't linked to it, or GitHub has no such PR; 403
   * without GitHub (or with a token GitHub refuses); 429 / 502 as for sync.
   */
  async pullRequest(
    userId: string,
    projectId: string,
    linkId: string,
    number: number,
  ): Promise<PullRequestDetail> {
    await this.projects.get(userId, projectId);
    const link = (await this.repo.links(projectId)).find((l) => l.id === linkId);
    if (!link) {
      throw new NotFoundException(apiError('NOT_FOUND', 'That repository isn’t linked here'));
    }
    const [owner, name] = link.fullName.split('/');
    if (!owner || !name) {
      throw new NotFoundException(apiError('NOT_FOUND', 'That repository isn’t linked here'));
    }
    const client = await this.api.client(userId);
    let detail;
    try {
      detail = await this.api.pullRequestDetail(client, owner, name, number);
    } catch (err) {
      if (githubStatus(err) === 404) {
        throw new NotFoundException(
          apiError(
            'NOT_FOUND',
            `Pull request #${String(number)} isn’t on GitHub, or your token can’t see it`,
          ),
        );
      }
      throw toHttp(err);
    }
    // Search by the name GitHub has now, which follows renames.
    const linkedTasks = await this.tasks.mentioningPullRequest(userId, detail.repoFullName, number);
    return { ...detail, linkedTasks };
  }

  /** Queues every repo linked to the project. 403 without GitHub. */
  async syncProject(userId: string, projectId: string): Promise<void> {
    await this.projects.get(userId, projectId);
    if (!(await this.accounts.findByUserId(userId))) throw notConnected();
    await this.queue.syncRepos((await this.repo.links(projectId)).map((l) => l.id));
  }

  /** Queues every repo you've linked, across projects. 403 without GitHub. */
  async syncAll(userId: string): Promise<void> {
    if (!(await this.accounts.findByUserId(userId))) throw notConnected();
    await this.queue.syncRepos(await this.repo.userLinkIds(userId));
  }
}
