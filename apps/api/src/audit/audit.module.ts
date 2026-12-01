import { Module } from '@nestjs/common';

import { AuditService } from './audit.service';

/** Import where a module records changes; time entries today, tasks/projects later. */
@Module({
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
