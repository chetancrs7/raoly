import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, Optional } from '@nestjs/common';
import type { IntegrationStatus, JobStatus, SystemStatus } from '@pm/shared';
import type { Queue } from 'bullmq';

import { AiProviderService } from '../ai';
import { APP_VERSION } from '../common/app-version';
import { withTimeout } from '../common/with-timeout';
import { GithubAccountsRepository } from '../github/github-accounts.repository';
import { GITHUB_SYNC_QUEUE } from '../github/github-sync.queue';
import { GoogleAccountsRepository } from '../google/google-accounts.repository';
import { CALENDAR_SYNC_QUEUE } from '../google-calendar/calendar-sync.queue';
import { RAG_INDEX_QUEUE } from '../google-drive/rag/rag-index.queue';
import { TASK_SYNC_QUEUE } from '../google-tasks/task-sync.queue';
import { CHECK_TIMEOUT_MS, HealthService } from '../health';
import { PROJECT_HEALTH_QUEUE } from '../project-health/project-health.queue';
import { WEEKLY_DIGEST_QUEUE } from '../weekly-digest/weekly-digest.queue';

/** Every BullMQ queue the API runs, in the order Settings → System status lists them. */
export const STATUS_QUEUES = [
  { name: TASK_SYNC_QUEUE, label: 'Google Tasks sync' },
  { name: CALENDAR_SYNC_QUEUE, label: 'Google Calendar sync' },
  { name: GITHUB_SYNC_QUEUE, label: 'GitHub sync' },
  { name: RAG_INDEX_QUEUE, label: 'Drive search index' },
  { name: PROJECT_HEALTH_QUEUE, label: 'Project health snapshots' },
  { name: WEEKLY_DIGEST_QUEUE, label: 'Weekly digest' },
] as const;

const ERROR_MAX = 200;

@Injectable()
export class StatusService {
  private readonly logger = new Logger(StatusService.name);
  private readonly queues: { name: string; label: string; queue?: Queue }[];

  // Queues are missing only while the OpenAPI spec is generated (no Redis).
  constructor(
    private readonly health: HealthService,
    private readonly googleAccounts: GoogleAccountsRepository,
    private readonly githubAccounts: GithubAccountsRepository,
    private readonly ai: AiProviderService,
    @Optional() @InjectQueue(TASK_SYNC_QUEUE) taskSync?: Queue,
    @Optional() @InjectQueue(CALENDAR_SYNC_QUEUE) calendarSync?: Queue,
    @Optional() @InjectQueue(GITHUB_SYNC_QUEUE) githubSync?: Queue,
    @Optional() @InjectQueue(RAG_INDEX_QUEUE) ragIndex?: Queue,
    @Optional() @InjectQueue(PROJECT_HEALTH_QUEUE) projectHealth?: Queue,
    @Optional() @InjectQueue(WEEKLY_DIGEST_QUEUE) weeklyDigest?: Queue,
  ) {
    const byName: Record<string, Queue | undefined> = {
      [TASK_SYNC_QUEUE]: taskSync,
      [CALENDAR_SYNC_QUEUE]: calendarSync,
      [GITHUB_SYNC_QUEUE]: githubSync,
      [RAG_INDEX_QUEUE]: ragIndex,
      [PROJECT_HEALTH_QUEUE]: projectHealth,
      [WEEKLY_DIGEST_QUEUE]: weeklyDigest,
    };
    this.queues = STATUS_QUEUES.map((q) => ({ ...q, queue: byName[q.name] }));
  }

  async getStatus(userId: string): Promise<SystemStatus> {
    const [health, jobs, integrations] = await Promise.all([
      this.health.deep(),
      this.jobStatuses(),
      this.integrationStatus(userId),
    ]);
    return {
      health,
      jobs,
      integrations,
      ai: this.ai.status(),
      app: {
        version: APP_VERSION,
        nodeVersion: process.version,
        uptimeSeconds: Math.floor(process.uptime()),
      },
    };
  }

  /**
   * The newest completed and newest failed job of each queue, from BullMQ's
   * own history: what each job's removeOnComplete / removeOnFail keeps. No
   * separate tracking. A queue whose history is empty reports nulls, and so
   * does one Redis can't be read for within 2 seconds (the health check shows why).
   */
  private jobStatuses(): Promise<JobStatus[]> {
    return Promise.all(
      this.queues.map(async ({ name, label, queue }): Promise<JobStatus> => {
        const none: JobStatus = { name, label, lastSuccess: null, lastFailure: null };
        if (!queue) return none;
        try {
          // Bounded: while Redis is down BullMQ would wait for it forever.
          const [completed, failed] = await withTimeout(
            Promise.all([queue.getCompleted(0, 0), queue.getFailed(0, 0)]),
            CHECK_TIMEOUT_MS,
          );
          const done = completed.at(0);
          const bad = failed.at(0);
          return {
            name,
            label,
            lastSuccess: done?.finishedOn
              ? { at: new Date(done.finishedOn).toISOString(), jobName: done.name }
              : null,
            lastFailure: bad?.finishedOn
              ? {
                  at: new Date(bad.finishedOn).toISOString(),
                  jobName: bad.name,
                  error: (bad.failedReason || 'unknown error').slice(0, ERROR_MAX),
                }
              : null,
          };
        } catch (err) {
          this.logger.warn(
            `Job history unreadable for ${name}: ${err instanceof Error ? err.message : String(err)}`,
          );
          return none;
        }
      }),
    );
  }

  private async integrationStatus(userId: string): Promise<IntegrationStatus> {
    const [google, github] = await Promise.all([
      this.googleAccounts.findByUserId(userId).catch(() => null),
      this.githubAccounts.findByUserId(userId).catch(() => null),
    ]);
    return {
      google: {
        connected: google !== null,
        email: google?.email ?? null,
        scopes: google?.scopes ?? [],
      },
      github: {
        connected: github !== null,
        username: github?.username ?? null,
        scopes: github?.scopes ?? [],
      },
    };
  }
}
