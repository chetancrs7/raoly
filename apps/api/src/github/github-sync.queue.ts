import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, Optional } from '@nestjs/common';
import type { Queue } from 'bullmq';

export const GITHUB_SYNC_QUEUE = 'github-sync';
/** Every linked repo of every user with GitHub connected. */
export const SYNC_ALL_JOB = 'sync-all';
export const SYNC_REPO_JOB = 'sync-repo';
/** The job scheduler's id. Upserting the same id replaces, so restarts never add a second. */
export const GITHUB_SYNC_SCHEDULER_ID = 'github-sync-every-30-min';
export const GITHUB_SYNC_PATTERN = '*/30 * * * *';

export interface SyncRepoJobData {
  linkId: string;
}

/**
 * Queues syncs of single repos (after linking, connecting, or Sync now).
 * One waiting job per repo: asking again while one is queued is a no-op.
 * The queue is missing only while the OpenAPI spec is generated.
 */
@Injectable()
export class GithubSyncQueue {
  private readonly logger = new Logger(GithubSyncQueue.name);

  constructor(@Optional() @InjectQueue(GITHUB_SYNC_QUEUE) private readonly queue?: Queue) {}

  async syncRepos(linkIds: string[]): Promise<void> {
    if (!this.queue) return;
    for (const linkId of linkIds) {
      await this.queue.add(SYNC_REPO_JOB, { linkId } satisfies SyncRepoJobData, {
        jobId: `repo-${linkId}`,
        attempts: 3,
        backoff: { type: 'exponential', delay: 10_000 },
        removeOnComplete: true,
        removeOnFail: true,
      });
    }
    if (linkIds.length > 0) this.logger.debug(`Queued ${String(linkIds.length)} repo sync(s)`);
  }
}
