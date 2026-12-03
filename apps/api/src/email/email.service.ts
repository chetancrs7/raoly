import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import {
  type ApiError,
  EMAIL_RATE_LIMIT_PER_HOUR,
  type EmailKind,
  type EmailLogEntry,
  GOOGLE_SCOPES,
} from '@pm/shared';
import type Redis from 'ioredis';

import { GoogleApiService } from '../google';
import { googleErrorMessage, googleStatus } from '../google/google-errors';
import { REDIS_CLIENT } from '../redis';
import { EmailLogRepository } from './email-log.repository';
import { GmailService } from './gmail.service';

const HOUR_MS = 60 * 60 * 1000;

const forbidden = (message: string) =>
  new ForbiddenException({ error: { code: 'FORBIDDEN', message } } satisfies ApiError);

export interface SendEmailInput {
  userId: string;
  to: string;
  subject: string;
  /** The plain-text part; always sent, for clients that don't show HTML. */
  text: string;
  /** The HTML part (wrap it in renderEmailShell). */
  html?: string;
  kind: EmailKind;
}

/**
 * Sending email from the user's Gmail: what every feature calls (never
 * GmailService directly). In order:
 * 1. Google connected with `gmail.send`, else 403 (reconnect).
 * 2. At most 30 sends per user per clock hour (Redis counter
 *    `email:count:{userId}:{hour}`), else 429 RATE_LIMITED. Attempts count,
 *    so a buggy loop stops at 30 even if Google is failing.
 * 3. Send through Gmail: Google refusing access → 403; anything else → 502.
 * 4. Log it in `email_log` and return the entry.
 * No retries: callers decide (a digest can be sent again).
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(
    private readonly gmail: GmailService,
    private readonly log: EmailLogRepository,
    private readonly google: GoogleApiService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  async send(input: SendEmailInput): Promise<EmailLogEntry> {
    const account = await this.google.connectedAccount(input.userId);
    if (!account) throw forbidden('Google isn’t connected. Connect it in Settings → Integrations.');
    if (!account.scopes.includes(GOOGLE_SCOPES.gmailSend)) {
      throw forbidden(
        'Raoly can’t send email yet. Reconnect Google in Settings → Integrations and allow Gmail.',
      );
    }

    await this.takeRateLimitSlot(input.userId);

    let sent: { providerMessageId: string };
    try {
      sent = await this.gmail.send(input.userId, {
        from: account.email,
        to: input.to,
        subject: input.subject,
        text: input.text,
        html: input.html,
      });
    } catch (err) {
      if (err instanceof HttpException) throw err; // e.g. access revoked while getting a token
      const status = googleStatus(err);
      this.logger.warn(`Gmail send failed (kind=${input.kind}): ${googleErrorMessage(err)}`);
      if (status === 401 || status === 403) {
        throw forbidden(
          `Gmail refused to send (${googleErrorMessage(err)}). Reconnect Google in Settings → Integrations.`,
        );
      }
      throw new HttpException(
        { error: { code: 'INTERNAL', message: googleErrorMessage(err) } } satisfies ApiError,
        HttpStatus.BAD_GATEWAY,
      );
    }

    const entry = await this.log.record({
      userId: input.userId,
      to: input.to,
      subject: input.subject,
      providerMessageId: sent.providerMessageId,
      kind: input.kind,
    });
    this.logger.log(`Email sent (kind=${input.kind}, log ${entry.id})`);
    return entry;
  }

  /** Counts this attempt in the current clock hour; 429 past the limit. */
  private async takeRateLimitSlot(userId: string): Promise<void> {
    const now = Date.now();
    const hour = Math.floor(now / HOUR_MS);
    const key = `email:count:${userId}:${String(hour)}`;
    const results = await this.redis
      .multi()
      .incr(key)
      .expire(key, 60 * 60, 'NX')
      .exec();
    const count = Number(results?.[0]?.[1] ?? 0);
    if (count > EMAIL_RATE_LIMIT_PER_HOUR) {
      const minutes = Math.ceil(((hour + 1) * HOUR_MS - now) / 60_000);
      throw new HttpException(
        {
          error: {
            code: 'RATE_LIMITED',
            message: `Email limit reached (${String(EMAIL_RATE_LIMIT_PER_HOUR)} an hour). Try again in ${String(minutes)} min.`,
          },
        } satisfies ApiError,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}
