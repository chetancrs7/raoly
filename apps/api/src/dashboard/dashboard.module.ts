import { Module } from '@nestjs/common';

import { DashboardController } from './dashboard.controller';
import { DashboardLayoutRepository } from './dashboard-layout.repository';
import { DashboardLayoutService } from './dashboard-layout.service';

/** GET/PUT /dashboard/layout and its reset. */
@Module({
  controllers: [DashboardController],
  providers: [DashboardLayoutService, DashboardLayoutRepository],
})
export class DashboardModule {}
