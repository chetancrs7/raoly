import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  type GithubConnectInput,
  type GithubConnectionStatus,
  type GithubLinkRepoInput,
  type GithubOverview,
  type GithubReposResponse,
  type LinkedRepo,
  type LinkedRepoList,
  type ProjectGithubView,
  type PullRequestDetail,
  zGithubConnectInput,
  zGithubConnectionStatus,
  zGithubLinkRepoInput,
  zGithubOverview,
  zGithubReposResponse,
  zId,
  zLinkedRepo,
  zLinkedRepoList,
  zPrNumber,
  zProjectGithubView,
  zPullRequestDetail,
} from '@pm/shared';

import { CurrentUser } from '../auth';
import { zodBody, zodParam } from '../common/pipes/zod-validation.pipe';
import { ApiErrorResponses, ApiUuidParam, ApiZodBody, ApiZodResponse } from '../common/swagger';
import { GithubService } from './github.service';

/** Your GitHub connection (a personal access token), your repos, and /github. */
@ApiTags('github')
@ApiErrorResponses(401)
@Controller('github')
export class GithubController {
  constructor(private readonly github: GithubService) {}

  @Get('status')
  @ApiOperation({
    operationId: 'getGithubStatus',
    summary: 'Whether GitHub is connected, and as whom',
  })
  @ApiZodResponse({ status: 200, description: 'Connection', schema: zGithubConnectionStatus })
  status(@CurrentUser('id') userId: string): Promise<GithubConnectionStatus> {
    return this.github.status(userId);
  }

  /** 400 if GitHub refuses the token; replaces any token you connected before. */
  @Post('connect')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'connectGithub',
    summary: 'Connect GitHub with a personal access token (checked with GitHub first)',
  })
  @ApiZodBody(zGithubConnectInput)
  @ApiZodResponse({ status: 200, description: 'Connected', schema: zGithubConnectionStatus })
  @ApiErrorResponses(400, 429, 502)
  connect(
    @CurrentUser('id') userId: string,
    @Body(zodBody(zGithubConnectInput)) body: GithubConnectInput,
  ): Promise<GithubConnectionStatus> {
    return this.github.connect(userId, body.token);
  }

  @Delete('disconnect')
  @HttpCode(204)
  @ApiOperation({
    operationId: 'disconnectGithub',
    summary: 'Forget your token (revoke it yourself at github.com/settings/tokens)',
  })
  @ApiZodResponse({ status: 204, description: 'Disconnected' })
  async disconnect(@CurrentUser('id') userId: string): Promise<void> {
    await this.github.disconnect(userId);
  }

  /** 403 without GitHub. */
  @Get('repos')
  @ApiOperation({
    operationId: 'listGithubRepos',
    summary: 'Your 300 most recently updated repositories, for linking',
  })
  @ApiZodResponse({ status: 200, description: 'Repositories', schema: zGithubReposResponse })
  @ApiErrorResponses(403, 429, 502)
  async repos(@CurrentUser('id') userId: string): Promise<GithubReposResponse> {
    return { repos: await this.github.repos(userId) };
  }

  /** From synced data: works without GitHub connected. */
  @Get('overview')
  @ApiOperation({
    operationId: 'getGithubOverview',
    summary: 'Every linked repo, weekly commits per project (16 weeks), recent activity',
  })
  @ApiZodResponse({ status: 200, description: 'Overview', schema: zGithubOverview })
  overview(@CurrentUser('id') userId: string): Promise<GithubOverview> {
    return this.github.overview(userId);
  }

  /** 403 without GitHub. */
  @Post('sync')
  @HttpCode(202)
  @ApiOperation({ operationId: 'syncGithub', summary: 'Sync every repo you’ve linked, now' })
  @ApiZodResponse({ status: 202, description: 'Queued' })
  @ApiErrorResponses(403)
  async sync(@CurrentUser('id') userId: string): Promise<void> {
    await this.github.syncAll(userId);
  }
}

const LinkIdParam = () =>
  ApiParam({ name: 'linkId', required: true, schema: { type: 'string', format: 'uuid' } });

/** A project's linked repos and its GitHub tab. 404 for a project that isn't yours. */
@ApiTags('github')
@ApiErrorResponses(401)
@Controller('projects')
export class ProjectGithubController {
  constructor(private readonly github: GithubService) {}

  @Get(':id/repos')
  @ApiOperation({ operationId: 'listProjectRepos', summary: 'GitHub repos linked to a project' })
  @ApiUuidParam()
  @ApiZodResponse({ status: 200, description: 'Oldest first', schema: zLinkedRepoList })
  @ApiErrorResponses(400, 404)
  repos(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
  ): Promise<LinkedRepoList> {
    return this.github.links(userId, id);
  }

  /** 403 without GitHub; 404 if your token can't see the repo; 409 already linked here. */
  @Post(':id/repos')
  @HttpCode(201)
  @ApiOperation({
    operationId: 'linkProjectRepo',
    summary: 'Link a GitHub repo to a project (syncs it straight away)',
  })
  @ApiUuidParam()
  @ApiZodBody(zGithubLinkRepoInput)
  @ApiZodResponse({ status: 201, description: 'Linked', schema: zLinkedRepo })
  @ApiErrorResponses(400, 403, 404, 409, 429, 502)
  link(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
    @Body(zodBody(zGithubLinkRepoInput)) body: GithubLinkRepoInput,
  ): Promise<LinkedRepo> {
    return this.github.link(userId, id, body.githubRepoId);
  }

  @Delete(':id/repos/:linkId')
  @HttpCode(204)
  @ApiOperation({
    operationId: 'unlinkProjectRepo',
    summary: 'Unlink a repo (its synced commits and pull requests go too)',
  })
  @ApiUuidParam()
  @LinkIdParam()
  @ApiZodResponse({ status: 204, description: 'Unlinked' })
  @ApiErrorResponses(400, 404)
  async unlink(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
    @Param('linkId', zodParam(zId)) linkId: string,
  ): Promise<void> {
    await this.github.unlink(userId, id, linkId);
  }

  /** From synced data: works without GitHub connected. */
  @Get(':id/github')
  @ApiOperation({
    operationId: 'getProjectGithub',
    summary: 'A project’s GitHub tab: repos, 90 days of commits, pull requests',
  })
  @ApiUuidParam()
  @ApiZodResponse({ status: 200, description: 'GitHub tab', schema: zProjectGithubView })
  @ApiErrorResponses(400, 404)
  view(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
  ): Promise<ProjectGithubView> {
    return this.github.projectView(userId, id);
  }

  /**
   * Fetched from GitHub when asked, never cached. 404 if the project isn't
   * yours, the repo isn't linked to it, or the PR isn't on GitHub; 403
   * without GitHub.
   */
  @Get(':id/github/repos/:linkId/pulls/:number')
  @ApiOperation({
    operationId: 'getProjectPullRequest',
    summary: 'A pull request in full (from GitHub, now) and your tasks that mention it',
  })
  @ApiUuidParam()
  @LinkIdParam()
  @ApiParam({ name: 'number', required: true, schema: { type: 'integer', minimum: 1 } })
  @ApiZodResponse({ status: 200, description: 'Pull request', schema: zPullRequestDetail })
  @ApiErrorResponses(400, 403, 404, 429, 502)
  pullRequest(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
    @Param('linkId', zodParam(zId)) linkId: string,
    @Param('number', zodParam(zPrNumber)) number: number,
  ): Promise<PullRequestDetail> {
    return this.github.pullRequest(userId, id, linkId, number);
  }

  /** 403 without GitHub. */
  @Post(':id/github/sync')
  @HttpCode(202)
  @ApiOperation({ operationId: 'syncProjectGithub', summary: 'Sync a project’s repos now' })
  @ApiUuidParam()
  @ApiZodResponse({ status: 202, description: 'Queued' })
  @ApiErrorResponses(400, 403, 404)
  async sync(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
  ): Promise<void> {
    await this.github.syncProject(userId, id);
  }
}
