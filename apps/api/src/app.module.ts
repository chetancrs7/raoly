import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { AiModule } from './ai';
import { AnalyticsModule } from './analytics';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuditModule } from './audit';
import { AuditLogModule } from './audit-log';
import { AuthModule } from './auth';
import { DashboardModule } from './dashboard';
import { EmailModule } from './email';
import { env } from './env';
import { ExportModule } from './export';
import { GithubModule } from './github';
import { GoogleModule } from './google';
import { GoogleCalendarModule } from './google-calendar';
import { GoogleDriveModule, RagModule } from './google-drive';
import { GoogleTasksModule } from './google-tasks';
import { MeetingPrepModule } from './meeting-prep';
import { OPENAPI_ONLY } from './openapi/mode';
import { PreferencesModule } from './preferences';
import { ProjectHealthModule } from './project-health';
import { ProjectsModule } from './projects';
import { bullConnection, RedisModule } from './redis';
import { SavedViewsModule } from './saved-views';
import { SearchModule } from './search';
import { TaskActivityModule } from './task-activity';
import { TaskCommentsModule } from './task-comments';
import { TasksModule } from './tasks';
import { TestAuthModule } from './test-auth';
import { TimeEntriesModule } from './time-entries';
import { TimeZoneModule } from './time-zone';
import { WeeklyDigestModule } from './weekly-digest';

@Module({
  imports: [
    // Background jobs (BullMQ), keys prefixed `pm-bull:`. Not while the
    // OpenAPI spec is generated: no Redis there (see openapi/mode.ts).
    ...(OPENAPI_ONLY
      ? []
      : [
          BullModule.forRootAsync({
            useFactory: () => ({ connection: bullConnection(env.REDIS_URL), prefix: 'pm-bull' }),
          }),
        ]),
    RedisModule,
    TimeZoneModule,
    AuthModule,
    ProjectsModule,
    TasksModule,
    TaskActivityModule,
    TaskCommentsModule,
    TimeEntriesModule,
    AuditModule,
    AuditLogModule,
    DashboardModule,
    GoogleModule,
    GoogleTasksModule,
    GoogleCalendarModule,
    MeetingPrepModule,
    EmailModule,
    GoogleDriveModule,
    RagModule,
    GithubModule,
    ProjectHealthModule,
    WeeklyDigestModule,
    AnalyticsModule,
    SavedViewsModule,
    AiModule,
    ExportModule,
    PreferencesModule,
    SearchModule,
    // E2E sign-in (POST /test/auth/session). Not imported at all unless
    // ENABLE_TEST_AUTH=true, so production has no such route; never while
    // generating the OpenAPI spec.
    ...(env.ENABLE_TEST_AUTH === 'true' && !OPENAPI_ONLY ? [TestAuthModule] : []),
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
