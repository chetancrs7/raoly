import { Module } from '@nestjs/common';

import { AiModule } from '../ai';
import { GoogleCalendarModule } from '../google-calendar';
import { RagModule } from '../google-drive/rag';
import { MeetingBriefRepository } from './meeting-brief.repository';
import { MeetingBriefService } from './meeting-brief.service';
import { MeetingPrepController } from './meeting-prep.controller';
import { MeetingPrepRepository } from './meeting-prep.repository';
import { MeetingPrepService } from './meeting-prep.service';

/** Meeting prep (notes, related tasks, AI briefs), on top of the calendar mirror. */
@Module({
  imports: [GoogleCalendarModule, AiModule, RagModule],
  controllers: [MeetingPrepController],
  providers: [
    MeetingPrepService,
    MeetingPrepRepository,
    MeetingBriefService,
    MeetingBriefRepository,
  ],
  exports: [MeetingPrepService],
})
export class MeetingPrepModule {}
