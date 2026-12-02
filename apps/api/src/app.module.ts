import { Module } from '@nestjs/common';

import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuditLogModule } from './audit-log';
import { AuthModule } from './auth';
import { GoogleModule } from './google';
import { ProjectsModule } from './projects';
import { RedisModule } from './redis';
import { TasksModule } from './tasks';
import { TimeEntriesModule } from './time-entries';

@Module({
  imports: [
    RedisModule,
    AuthModule,
    ProjectsModule,
    TasksModule,
    TimeEntriesModule,
    AuditLogModule,
    GoogleModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
