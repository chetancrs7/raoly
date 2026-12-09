import { Injectable } from '@nestjs/common';
import {
  AUDIT_EXPORT_MAX_ROWS,
  type AuditLogExportQuery,
  type AuditLogFilter,
  type AuditLogPage,
} from '@pm/shared';

import { auditCsv } from './audit-csv';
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

  /** The filtered log as CSV, newest first, at most AUDIT_EXPORT_MAX_ROWS rows. */
  async exportCsv(
    userId: string,
    filter: AuditLogExportQuery,
  ): Promise<{ csv: string; rows: number; total: number }> {
    const { items, total } = await this.repo.list(userId, filter, 1, AUDIT_EXPORT_MAX_ROWS);
    return { csv: auditCsv(items), rows: items.length, total };
  }
}
