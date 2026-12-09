import { Global, Module } from '@nestjs/common';

import { AuditService } from './audit.service';

/**
 * The audit ledger's writer, global like RedisModule: time entries, tasks,
 * projects, dependencies and time blocks all record their changes, so every
 * module can inject AuditService without importing this one.
 */
@Global()
@Module({
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
