import { Injectable } from '@nestjs/common';
import type { AuditLogFilter, AuditLogPage } from '@pm/shared';

import { AuditLogRepository } from './audit-log.repository';

/** Read side of the audit ledger. Writes stay in `AuditService` (../audit). */
@Injectable()
export class AuditLogService {
  constructor(private readonly repo: AuditLogRepository) {}

  async list(
    userId: string,
    filter: AuditLogFilter,
    page: number,
    pageSize: number,
  ): Promise<AuditLogPage> {
    const { items, total } = await this.repo.list(userId, filter, page, pageSize);
    return { items, page, pageSize, total, totalPages: Math.ceil(total / pageSize) };
  }
}
