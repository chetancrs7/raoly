import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';

import { PROJECT_HEALTH_QUEUE, SNAPSHOT_ALL_JOB } from './project-health.queue';
import { ProjectHealthService } from './project-health.service';

/** The nightly snapshot of every active project, one after another. */
@Processor(PROJECT_HEALTH_QUEUE, { concurrency: 1 })
export class ProjectHealthProcessor extends WorkerHost {
  private readonly logger = new Logger(ProjectHealthProcessor.name);

  constructor(private readonly health: ProjectHealthService) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== SNAPSHOT_ALL_JOB) {
      this.logger.warn(`Unknown job "${job.name}" ignored`);
      return;
    }
    const { computed, failed } = await this.health.snapshotAllActive();
    this.logger.log(`Project health: ${String(computed)} snapshots, ${String(failed)} failed`);
  }
}
