import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { type HealthDeep, zHealthDeep } from '@pm/shared';

import { Public } from '../auth';
import { ApiZodResponse } from '../common/swagger';
import { HealthService } from './health.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly service: HealthService) {}

  /**
   * Public so an external monitor can call it without a session. It only says
   * whether Postgres and Redis answer. Always 200: read `status`.
   */
  @Public()
  @Get('deep')
  @ApiOperation({
    operationId: 'getHealthDeep',
    summary: 'Deep health check: probes Postgres and Redis, with latency',
  })
  @ApiZodResponse({ status: 200, description: 'Deep health', schema: zHealthDeep })
  deep(): Promise<HealthDeep> {
    return this.service.deep();
  }
}
