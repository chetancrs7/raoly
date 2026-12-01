import { Module } from '@nestjs/common';

import { AuditLogController } from './audit-log.controller';
import { AuditLogRepository } from './audit-log.repository';
import { AuditLogService } from './audit-log.service';

/**
 * GET /audit-log. Its own module, not part of time entries: the log will
 * cover projects and tasks too once their services record changes.
 */
@Module({
  controllers: [AuditLogController],
  providers: [AuditLogService, AuditLogRepository],
})
export class AuditLogModule {}
