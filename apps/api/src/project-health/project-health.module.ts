import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { OPENAPI_ONLY } from '../openapi/mode';
import { ProjectsModule } from '../projects';
import { HealthDataGathererService } from './health-data-gatherer.service';
import { ProjectHealthController } from './project-health.controller';
import { ProjectHealthProcessor } from './project-health.processor';
import { PROJECT_HEALTH_QUEUE } from './project-health.queue';
import { ProjectHealthRepository } from './project-health.repository';
import { ProjectHealthScheduler } from './project-health.scheduler';
import { ProjectHealthService } from './project-health.service';

/**
 * Project health scores: computed on demand and nightly at 03:00. The
 * queue, its worker and the scheduler are left out while the OpenAPI spec
 * is generated (no Redis there).
 */
@Module({
  imports: [
    ProjectsModule,
    ...(OPENAPI_ONLY ? [] : [BullModule.registerQueue({ name: PROJECT_HEALTH_QUEUE })]),
  ],
  controllers: [ProjectHealthController],
  providers: [
    HealthDataGathererService,
    ProjectHealthRepository,
    ProjectHealthService,
    ...(OPENAPI_ONLY ? [] : [ProjectHealthProcessor, ProjectHealthScheduler]),
  ],
})
export class ProjectHealthModule {}
