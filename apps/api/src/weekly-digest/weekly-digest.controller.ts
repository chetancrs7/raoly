import { Body, Controller, Get, HttpCode, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type DigestPreviewResponse,
  type DigestSettings,
  type UpdateDigestSettingsInput,
  zDigestPreviewResponse,
  zDigestSettings,
  zUpdateDigestSettingsInput,
} from '@pm/shared';

import { CurrentUser } from '../auth';
import { zodBody } from '../common/pipes/zod-validation.pipe';
import { ApiErrorResponses, ApiZodBody, ApiZodResponse } from '../common/swagger';
import { WeeklyDigestService } from './weekly-digest.service';

/** The weekly digest: Settings → Notifications. */
@ApiTags('weekly-digest')
@ApiErrorResponses(401)
@Controller('weekly-digest')
export class WeeklyDigestController {
  constructor(private readonly digest: WeeklyDigestService) {}

  @Get('settings')
  @ApiOperation({
    operationId: 'getDigestSettings',
    summary: 'Whether the weekly digest is on, its time zone, and the next and last send',
  })
  @ApiZodResponse({ status: 200, description: 'Digest settings', schema: zDigestSettings })
  settings(@CurrentUser('id') userId: string): Promise<DigestSettings> {
    return this.digest.settings(userId);
  }

  @Put('settings')
  @ApiOperation({
    operationId: 'updateDigestSettings',
    summary: 'Turn the weekly digest on or off',
  })
  @ApiZodBody(zUpdateDigestSettingsInput)
  @ApiZodResponse({ status: 200, description: 'Digest settings', schema: zDigestSettings })
  @ApiErrorResponses(400)
  update(
    @CurrentUser('id') userId: string,
    @Body(zodBody(zUpdateDigestSettingsInput)) body: UpdateDigestSettingsInput,
  ): Promise<DigestSettings> {
    return this.digest.setWeeklyDigest(userId, body.weeklyDigest);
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
