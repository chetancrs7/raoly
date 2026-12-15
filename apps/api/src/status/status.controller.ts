import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { type SystemStatus, zSystemStatus } from '@pm/shared';

import { CurrentUser } from '../auth';
import { ApiErrorResponses, ApiZodResponse } from '../common/swagger';
import { StatusService } from './status.service';

/**
 * Settings → System status. Signed in only: it names your connected accounts
 * and the background jobs. External monitors use the public /health/deep.
 */
@ApiTags('status')
@ApiErrorResponses(401)
@Controller('status')
export class StatusController {
  constructor(private readonly service: StatusService) {}

  @Get()
  @ApiOperation({
    operationId: 'getStatus',
    summary: 'System status: health, background jobs, integrations, AI',
  })
  @ApiZodResponse({ status: 200, description: 'System status', schema: zSystemStatus })
  get(@CurrentUser('id') userId: string): Promise<SystemStatus> {
    return this.service.getStatus(userId);
  }
}
