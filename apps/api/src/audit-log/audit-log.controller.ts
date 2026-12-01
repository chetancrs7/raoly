import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { type AuditLogPage, zAuditLogFilter, zAuditLogPage, zPaginationQuery } from '@pm/shared';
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
}
