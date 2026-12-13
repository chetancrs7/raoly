import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { db, googleAccounts } from '@pm/db';
import { GOOGLE_SCOPES } from '@pm/shared';
import type { Job } from 'bullmq';

import { googleErrorMessage } from '../google/google-errors';
import { SEND_DUE_DIGESTS_JOB, WEEKLY_DIGEST_QUEUE } from './weekly-digest.queue';
import { type ScheduledOutcome, WeeklyDigestService } from './weekly-digest.service';

/** Users whose Google connection allows sending mail. */
async function usersWithGmail(): Promise<string[]> {
  const rows = await db
    .select({ userId: googleAccounts.userId, scopes: googleAccounts.scopes })
    .from(googleAccounts);
  return rows.filter((r) => r.scopes.includes(GOOGLE_SCOPES.gmailSend)).map((r) => r.userId);
}

/**
 * The hourly check: every user with Gmail, one after another, gets their
 * digest if it's their send hour where they are (preferences; default
 * Sunday 18:xx), the switch is on, and it hasn't gone out for that week.
 * Hourly is enough for half- and quarter-hour zones too: the check matches
 * the local hour, and every local hour contains a :00 UTC run. One failing
 * doesn't stop the others.
 */
@Processor(WEEKLY_DIGEST_QUEUE, { concurrency: 1 })
export class WeeklyDigestProcessor extends WorkerHost {
  private readonly logger = new Logger(WeeklyDigestProcessor.name);

  constructor(private readonly digest: WeeklyDigestService) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== SEND_DUE_DIGESTS_JOB) {
      this.logger.warn(`Unknown job "${job.name}" ignored`);
      return;
    }
    // A job added by hand can carry `{ at: ISO }` to run the check as of
    // then (catching up after downtime, or testing); the schedule never does.
    const at = (job.data as { at?: unknown } | undefined)?.at;
    const now = typeof at === 'string' && !Number.isNaN(Date.parse(at)) ? new Date(at) : new Date();
    const counts: Partial<Record<ScheduledOutcome | 'failed', number>> = {};
    for (const userId of await usersWithGmail()) {
      let outcome: ScheduledOutcome | 'failed';
      try {
        outcome = await this.digest.sendIfDue(userId, now);
      } catch (err) {
        outcome = 'failed';
        this.logger.warn(`Weekly digest for ${userId} failed: ${googleErrorMessage(err)}`);
      }
      counts[outcome] = (counts[outcome] ?? 0) + 1;
    }
    if (counts.sent || counts.failed) {
      this.logger.log(
        `Weekly digests: ${String(counts.sent ?? 0)} sent, ${String(counts.failed ?? 0)} failed`,
      );
    }
  }
}
