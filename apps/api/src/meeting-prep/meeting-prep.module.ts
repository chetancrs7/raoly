import { Module } from '@nestjs/common';

import { GoogleCalendarModule } from '../google-calendar';
import { MeetingPrepController } from './meeting-prep.controller';
import { MeetingPrepRepository } from './meeting-prep.repository';
import { MeetingPrepService } from './meeting-prep.service';

/** Meeting prep v1 (notes + related tasks), on top of the calendar mirror. */
@Module({
  imports: [GoogleCalendarModule],
  controllers: [MeetingPrepController],
  providers: [MeetingPrepService, MeetingPrepRepository],
  exports: [MeetingPrepService],
})
export class MeetingPrepModule {}
