import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { AiModule } from '../ai';
import { GithubModule } from '../github';
import { GoogleModule } from '../google';
import { HealthModule } from '../health';
import { OPENAPI_ONLY } from '../openapi/mode';
import { StatusController } from './status.controller';
import { STATUS_QUEUES, StatusService } from './status.service';

@Module({
  imports: [
    HealthModule,
    GoogleModule,
    GithubModule,
    AiModule,
    // Read-only handles on the queues the feature modules run. Not while the
    // OpenAPI spec is generated: no Redis there (see openapi/mode.ts).
    ...(OPENAPI_ONLY
      ? []
      : [BullModule.registerQueue(...STATUS_QUEUES.map(({ name }) => ({ name })))]),
  ],
  controllers: [StatusController],
  providers: [StatusService],
})
export class StatusModule {}
