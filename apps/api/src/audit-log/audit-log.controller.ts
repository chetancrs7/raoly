import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import {
  AUDIT_EXPORT_MAX_ROWS,
  type AuditLogExportQuery,
  type AuditLogPage,
  zAuditLogExportQuery,
  zAuditLogFilter,
  zAuditLogPage,
  zPaginationQuery,
} from '@pm/shared';
import type { Response } from 'express';
import type { z } from 'zod';

import { CurrentUser } from '../auth';
import { zodQuery } from '../common/pipes/zod-validation.pipe';
import { ApiErrorResponses, ApiZodQuery, ApiZodResponse } from '../common/swagger';
import { AuditLogService } from './audit-log.service';

// Flat query string: ?page=1&pageSize=50&entity=time_entry&entityId=…&action=update&from=…&to=…
const zListAuditLogQuery = zPaginationQuery.extend(zAuditLogFilter.shape);
type ListAuditLogQuery = z.infer<typeof zListAuditLogQuery>;

@ApiTags('audit-log')
@ApiErrorResponses(401)
@Controller('audit-log')
export class AuditLogController {
  constructor(private readonly service: AuditLogService) {}

  @Get()
  @ApiOperation({
    operationId: 'listAuditLog',
    summary: 'List audit log entries, newest first (paginated, filtered)',
  })
  @ApiZodQuery(zListAuditLogQuery)
  @ApiZodResponse({ status: 200, description: 'Paginated audit log', schema: zAuditLogPage })
  @ApiErrorResponses(400)
  list(
    @CurrentUser('id') userId: string,
    @Query(zodQuery(zListAuditLogQuery)) query: ListAuditLogQuery,
  ): Promise<AuditLogPage> {
    const { page, pageSize, ...filter } = query;
    return this.service.list(userId, filter, page, pageSize);
  }

  /**
   * The log as a CSV download, with the list's filters (no paging), newest
   * first. At most AUDIT_EXPORT_MAX_ROWS rows: `X-Total-Count` says how many
   * matched, so a client can tell the user to narrow the dates. Its own
   * route, not `?format=csv`: a different response type, and a plain
   * `<a href download>` (cookie auth) can fetch it.
   */
  @Get('export.csv')
  @ApiOperation({
    operationId: 'exportAuditLogCsv',
    summary: `Export the audit log as CSV (same filters, newest first, up to ${String(AUDIT_EXPORT_MAX_ROWS)} rows)`,
  })
  @ApiZodQuery(zAuditLogExportQuery)
  @ApiProduces('text/csv')
  @ApiErrorResponses(400)
  async exportCsv(
    @CurrentUser('id') userId: string,
    @Query(zodQuery(zAuditLogExportQuery)) query: AuditLogExportQuery,
    @Res() res: Response,
  ): Promise<void> {
    const { csv, total } = await this.service.exportCsv(userId, query);
    const filename = `audit-${new Date().toISOString().slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('X-Total-Count', String(total));
    res.setHeader('Cache-Control', 'no-store');
    res.send(csv);
  }
}
