import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { AiModule } from '../ai';
import { EmailModule } from '../email';
import { GoogleModule } from '../google';
import { GoogleCalendarModule } from '../google-calendar';
import { OPENAPI_ONLY } from '../openapi/mode';
import { DigestComposerService } from './digest-composer.service';
import { DigestDataRepository } from './digest-data.repository';
import { WeeklyDigestController } from './weekly-digest.controller';
import { WeeklyDigestProcessor } from './weekly-digest.processor';
import { WEEKLY_DIGEST_QUEUE } from './weekly-digest.queue';
import { WeeklyDigestScheduler } from './weekly-digest.scheduler';
import { WeeklyDigestService } from './weekly-digest.service';

/**
 * The weekly digest email. The queue, its worker and the scheduler are left
 * out while the OpenAPI spec is generated (no Redis there).
 */
@Module({
  imports: [
    AiModule, // the weekly reflection
    EmailModule,
    GoogleModule,
    GoogleCalendarModule,
    ...(OPENAPI_ONLY ? [] : [BullModule.registerQueue({ name: WEEKLY_DIGEST_QUEUE })]),
  ],
  controllers: [WeeklyDigestController],
  providers: [
    DigestComposerService,
    DigestDataRepository,
    WeeklyDigestService,
    ...(OPENAPI_ONLY ? [] : [WeeklyDigestProcessor, WeeklyDigestScheduler]),
  ],
  exports: [WeeklyDigestService],
})
export class WeeklyDigestModule {}
