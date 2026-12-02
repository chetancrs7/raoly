import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';

import { TimeZoneInterceptor } from './time-zone.interceptor';
import { UserTimeZoneService } from './user-time-zone.service';

/** Each user's browser time zone, for work that runs without a request. */
@Global()
@Module({
  providers: [UserTimeZoneService, { provide: APP_INTERCEPTOR, useClass: TimeZoneInterceptor }],
  exports: [UserTimeZoneService],
})
export class TimeZoneModule {}
