import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  HttpCode,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type ApiError,
  type EmailSendResult,
  type SendTestEmailInput,
  zEmailSendResult,
  zSendTestEmailInput,
} from '@pm/shared';

import { CurrentUser } from '../auth';
import { zodBody } from '../common/pipes/zod-validation.pipe';
import { ApiErrorResponses, ApiZodBody, ApiZodResponse } from '../common/swagger';
import { GoogleApiService } from '../google';
import { EmailService } from './email.service';
import { EMAIL_BRAND, escapeHtml, renderEmailShell } from './email-shell';

/** Email plumbing. Only a test send for now; features use EmailService. */
@ApiTags('email')
@ApiErrorResponses(401)
@Controller('email')
export class EmailController {
  constructor(
    private readonly email: EmailService,
    private readonly google: GoogleApiService,
  ) {}

  /**
   * Sends a test email to your own connected Google address, and nowhere
   * else: this endpoint must never become a way to email other people.
   * 400 for any other address, 403 without Google or Gmail access, 429 past
   * 30 an hour, 502 if Gmail fails.
   */
  @Post('send-test')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'sendTestEmail',
    summary: 'Send a test email to your connected Google address',
  })
  @ApiZodBody(zSendTestEmailInput)
  @ApiZodResponse({ status: 200, description: 'Sent', schema: zEmailSendResult })
  @ApiErrorResponses(400, 403, 429)
  async sendTest(
    @CurrentUser('id') userId: string,
    @Body(zodBody(zSendTestEmailInput)) body: SendTestEmailInput,
  ): Promise<EmailSendResult> {
    const account = await this.google.connectedAccount(userId);
    if (!account) {
      throw new ForbiddenException({
        error: {
          code: 'FORBIDDEN',
          message: 'Google isn’t connected. Connect it in Settings → Integrations.',
        },
      } satisfies ApiError);
    }
    if (body.to.toLowerCase() !== account.email.toLowerCase()) {
      throw new BadRequestException({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'A test email can only go to your connected Google address',
          details: { to: [`Use ${account.email}`] },
        },
      } satisfies ApiError);
    }

    const sentAt = new Date();
    const when = sentAt.toUTCString();
    const subject = body.subject ?? `${EMAIL_BRAND} test email`;
    const entry = await this.email.send({
      userId,
      to: account.email,
      subject,
      text: [
        `This is a test email from ${EMAIL_BRAND}.`,
        '',
        `Sent: ${when}`,
        `Account: ${account.email}`,
        '',
        'If you’re reading this, sending from your Gmail works.',
      ].join('\n'),
      html: renderEmailShell({
        title: 'Gmail sending works',
        body: [
          `<p style="margin:0 0 12px;">This is a test email from ${EMAIL_BRAND}.</p>`,
          `<p style="margin:0 0 12px;"><strong>Sent:</strong> ${escapeHtml(when)}<br>`,
          `<strong>Account:</strong> ${escapeHtml(account.email)}</p>`,
          '<p style="margin:0;">If you’re reading this, sending from your Gmail works.</p>',
        ].join('\n'),
      }),
      kind: 'test',
    });

    return {
      id: entry.id,
      to: entry.to,
      subject: entry.subject,
      providerMessageId: entry.providerMessageId,
      sentAt: entry.sentAt,
    };
  }
}
