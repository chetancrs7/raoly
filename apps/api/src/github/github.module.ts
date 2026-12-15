import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { OPENAPI_ONLY } from '../openapi/mode';
import { ProjectsModule } from '../projects';
import { TasksModule } from '../tasks';
import { GithubController, ProjectGithubController } from './github.controller';
import { GithubRepository } from './github.repository';
import { GithubService } from './github.service';
import { GithubAccountsRepository } from './github-accounts.repository';
import { GithubApiService } from './github-api.service';
import { GithubSyncProcessor } from './github-sync.processor';
import { GITHUB_SYNC_QUEUE, GithubSyncQueue } from './github-sync.queue';
import { GithubSyncScheduler } from './github-sync.scheduler';
import { GithubSyncService } from './github-sync.service';

/**
 * GitHub, read-only, with a personal access token per user: repos linked to
 * projects, commits and pull requests synced every 30 minutes. The queue,
 * its worker and the scheduler are left out while the OpenAPI spec is
 * generated (no Redis there).
 */
@Module({
  imports: [
    ProjectsModule,
    TasksModule,
    ...(OPENAPI_ONLY ? [] : [BullModule.registerQueue({ name: GITHUB_SYNC_QUEUE })]),
  ],
  controllers: [GithubController, ProjectGithubController],
  providers: [
    GithubAccountsRepository,
    GithubApiService,
    GithubRepository,
    GithubService,
    GithubSyncQueue,
    GithubSyncService,
    ...(OPENAPI_ONLY ? [] : [GithubSyncProcessor, GithubSyncScheduler]),
  ],
  exports: [GithubAccountsRepository],
})
export class GithubModule {}
