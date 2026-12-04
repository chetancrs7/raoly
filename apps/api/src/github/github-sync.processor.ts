import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { type Job, UnrecoverableError } from 'bullmq';

import { GithubRepository } from './github.repository';
import {
  GITHUB_SYNC_QUEUE,
  SYNC_ALL_JOB,
  SYNC_REPO_JOB,
  type SyncRepoJobData,
} from './github-sync.queue';
import { GithubSyncError, GithubSyncService } from './github-sync.service';

/**
 * `sync-repo`: one linked repo, retried when GitHub has a bad minute or the
 * rate limit is spent, not when the token or the repo is the problem.
 * `sync-all` (every 30 min): every link whose owner has GitHub connected,
 * one after another, the least recently synced first; one failing doesn't
 * stop the rest (its error is on the link).
 */
@Processor(GITHUB_SYNC_QUEUE, { concurrency: 2 })
export class GithubSyncProcessor extends WorkerHost {
  private readonly logger = new Logger(GithubSyncProcessor.name);

  constructor(
    private readonly sync: GithubSyncService,
    private readonly repo: GithubRepository,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name === SYNC_REPO_JOB) {
      const { linkId } = job.data as SyncRepoJobData;
      try {
        await this.sync.syncLink(linkId);
      } catch (err) {
        if (err instanceof GithubSyncError && !err.transient)
          throw new UnrecoverableError(err.message);
        throw err;
      }
      return;
    }
    if (job.name === SYNC_ALL_JOB) {
      let synced = 0;
      let failed = 0;
      for (const { linkId } of await this.repo.syncableLinks()) {
        try {
          if ((await this.sync.syncLink(linkId)).result === 'synced') synced++;
        } catch {
          failed++;
        }
      }
      if (synced || failed) {
        this.logger.log(`GitHub sync: ${String(synced)} repos synced, ${String(failed)} failed`);
      }
      return;
    }
    this.logger.warn(`Unknown job "${job.name}" ignored`);
  }
}
