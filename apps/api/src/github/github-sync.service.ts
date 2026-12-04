import { Injectable, Logger } from '@nestjs/common';

import { GithubRepository } from './github.repository';
import { GithubAccountsRepository } from './github-accounts.repository';
import { GithubApiService } from './github-api.service';
import { githubErrorMessage, githubStatus, isRateLimited } from './github-errors';

const HOUR_MS = 3_600_000;
/** The first sync reaches back this far (the project tab shows 90 days). */
const FIRST_SYNC_DAYS = 90;

export type SyncOutcome =
  | { result: 'synced'; commits: number; pullRequests: number }
  | { result: 'skipped'; reason: string };

/** A sync failure, with whether trying again later can help. */
export class GithubSyncError extends Error {
  constructor(
    message: string,
    readonly transient: boolean,
  ) {
    super(message);
    this.name = 'GithubSyncError';
  }
}

/**
 * Syncs one linked repo: finds it by GitHub id (so renames and transfers
 * follow), fetches commits since the last sync (an hour of overlap: commit
 * dates aren't push order) or the last 90 days the first time, and the 50
 * most recently updated pull requests. A failure is recorded on the link and
 * shown in the UI; the next sync that works clears it.
 */
@Injectable()
export class GithubSyncService {
  private readonly logger = new Logger(GithubSyncService.name);

  constructor(
    private readonly api: GithubApiService,
    private readonly accounts: GithubAccountsRepository,
    private readonly repo: GithubRepository,
  ) {}

  async syncLink(linkId: string): Promise<SyncOutcome> {
    const found = await this.repo.linkWithOwner(linkId);
    if (!found) return { result: 'skipped', reason: 'unlinked' };
    const { link, userId } = found;
    const account = await this.accounts.findByUserId(userId);
    if (!account) return { result: 'skipped', reason: 'GitHub not connected' };

    try {
      const client = await this.api.client(userId);
      const ref = await this.api.repoById(client, link.githubRepoId);
      if (!ref) {
        throw new GithubSyncError(
          `${link.fullName} wasn’t found, or your token can’t see it any more`,
          false,
        );
      }
      const since = link.lastSyncedAt
        ? new Date(link.lastSyncedAt.getTime() - HOUR_MS)
        : new Date(Date.now() - FIRST_SYNC_DAYS * 24 * HOUR_MS);
      const [commits, pulls] = await Promise.all([
        this.api.commitsSince(client, ref, since),
        this.api.pullRequests(client, ref),
      ]);
      await this.repo.saveSync(link.id, ref.fullName, commits, pulls);
      this.logger.log(
        `Synced ${ref.fullName}: ${String(commits.length)} commits, ${String(pulls.length)} PRs`,
      );
      return { result: 'synced', commits: commits.length, pullRequests: pulls.length };
    } catch (err) {
      const failure = classify(err);
      this.logger.warn(`Sync of ${link.fullName} failed: ${failure.message}`);
      await this.repo.markSyncError(link.id, failure.message);
      throw failure;
    }
  }
}

function classify(err: unknown): GithubSyncError {
  if (err instanceof GithubSyncError) return err;
  if (isRateLimited(err)) {
    return new GithubSyncError('GitHub’s rate limit for your token is spent; retrying later', true);
  }
  const status = githubStatus(err);
  if (status === 401) {
    return new GithubSyncError(
      'GitHub refused your token (revoked or expired). Reconnect in Settings → Integrations.',
      false,
    );
  }
  if (status === 403 || status === 404 || status === 451) {
    return new GithubSyncError(
      `Your token can’t read this repository (${githubErrorMessage(err)})`,
      false,
    );
  }
  return new GithubSyncError(githubErrorMessage(err), true);
}
