import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type DigestPreviewResponse,
  type DigestSettings,
  zDigestPreviewResponse,
  zDigestSettings,
} from '@pm/shared';

import { CurrentUser } from '../auth';
import { ApiErrorResponses, ApiZodResponse } from '../common/swagger';
import { WeeklyDigestService } from './weekly-digest.service';

/** The weekly digest: Settings → Notifications. Its switch, day and hour are preferences. */
@ApiTags('weekly-digest')
@ApiErrorResponses(401)
@Controller('weekly-digest')
export class WeeklyDigestController {
  constructor(private readonly digest: WeeklyDigestService) {}

  @Get('settings')
  @ApiOperation({
    operationId: 'getDigestSettings',
    summary:
      'The weekly digest’s time zone and its next and last send (switch, day and hour: /preferences)',
  })
  @ApiZodResponse({ status: 200, description: 'Digest settings', schema: zDigestSettings })
  settings(@CurrentUser('id') userId: string): Promise<DigestSettings> {
    return this.digest.settings(userId);
  }

  /**
   * Sends this week's digest now to your connected Gmail address (whether
   * or not the switch is on; it doesn't count as the week's scheduled one).
   * 403 without Gmail access, 429 past the email limit, 502 if Gmail fails.
   */
  @Post('preview')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'sendDigestPreview',
    summary: 'Send this week’s digest to yourself now',
  })
  @ApiZodResponse({ status: 200, description: 'Sent', schema: zDigestPreviewResponse })
  @ApiErrorResponses(403, 429)
  preview(@CurrentUser('id') userId: string): Promise<DigestPreviewResponse> {
    return this.digest.preview(userId);
  }
}
