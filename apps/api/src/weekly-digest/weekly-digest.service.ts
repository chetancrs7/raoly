import { ForbiddenException, Inject, Injectable, Logger } from '@nestjs/common';
import { db, eq, notificationSettings } from '@pm/db';
import {
  type ApiError,
  type DigestPreviewResponse,
  type DigestSettings,
  GOOGLE_SCOPES,
} from '@pm/shared';
import type Redis from 'ioredis';

import { EmailService } from '../email';
import { GoogleApiService } from '../google';
import { REDIS_CLIENT } from '../redis';
import { UserTimeZoneService } from '../time-zone';
import {
  type ComposedDigest,
  DigestComposerService,
  digestWeek,
  isDigestHour,
  nextDigestAt,
} from './digest-composer.service';
import { DigestDataRepository } from './digest-data.repository';

/** The "sent this week" mark outlives the week a little (clock and zone changes). */
const SENT_MARK_TTL_S = 14 * 24 * 60 * 60;

const forbidden = (message: string) =>
  new ForbiddenException({ error: { code: 'FORBIDDEN', message } } satisfies ApiError);

export type ScheduledOutcome = 'sent' | 'off' | 'no_gmail' | 'not_due' | 'already_sent';

/**
 * The weekly digest: composing it, sending it to your connected Gmail
 * address through EmailService (kind `digest`), and the Sunday 18:00
 * schedule. A scheduled send happens once per ISO week (Redis
 * `digest:{userId}:{isoWeek}`, claimed before sending); previews don't count.
 */
@Injectable()
export class WeeklyDigestService {
  private readonly logger = new Logger(WeeklyDigestService.name);

  constructor(
    private readonly composer: DigestComposerService,
    private readonly email: EmailService,
    private readonly google: GoogleApiService,
    private readonly data: DigestDataRepository,
    private readonly timeZones: UserTimeZoneService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  /** Send this week's digest now, whatever the switch and schedule say. 403 without Gmail. */
  async preview(userId: string, now = new Date()): Promise<DigestPreviewResponse> {
    const to = await this.mailbox(userId);
    if (!to) throw forbidden('Connect Google and allow Gmail to get the digest.');
    const digest = await this.composer.compose(userId, now);
    return this.send(userId, to, digest);
  }

  /**
   * The scheduled path, for one user: only when the switch is on, Gmail is
   * allowed, it's Sunday 18:xx in their zone, and this week's digest hasn't
   * gone out. Throws if sending fails (the week stays unclaimed, so the next
   * hourly run can't retry outside 18:xx, but a later week still works).
   */
  async sendIfDue(userId: string, now = new Date()): Promise<ScheduledOutcome> {
    if (!(await this.isOn(userId))) return 'off';
    const to = await this.mailbox(userId);
    if (!to) return 'no_gmail';
    const timeZone = await this.timeZones.get(userId);
    if (!isDigestHour(now, timeZone)) return 'not_due';

    // Claim the week first: of two runs, only one composes and sends.
    const key = `digest:${userId}:${digestWeek(now, timeZone).isoWeek}`;
    const claimed = await this.redis.set(key, 'sending', 'EX', SENT_MARK_TTL_S, 'NX');
    if (claimed !== 'OK') return 'already_sent';
    try {
      const sent = await this.send(userId, to, await this.composer.compose(userId, now));
      await this.redis.set(key, sent.emailLogId, 'EX', SENT_MARK_TTL_S);
      return 'sent';
    } catch (err) {
      await this.redis.del(key);
      throw err;
    }
  }

  async settings(userId: string, now = new Date()): Promise<DigestSettings> {
    const [weeklyDigest, timeZone, lastSent] = await Promise.all([
      this.isOn(userId),
      this.timeZones.get(userId),
      this.data.lastDigestAt(userId),
    ]);
    return {
      weeklyDigest,
      timeZone,
      nextSendAt: weeklyDigest ? nextDigestAt(now, timeZone).toISOString() : null,
      lastSentAt: lastSent?.toISOString() ?? null,
    };
  }

  async setWeeklyDigest(userId: string, on: boolean): Promise<DigestSettings> {
    await db
      .insert(notificationSettings)
      .values({ userId, weeklyDigest: on })
      .onConflictDoUpdate({
        target: notificationSettings.userId,
        set: { weeklyDigest: on, updatedAt: new Date() },
      });
    return this.settings(userId);
  }

  /** On unless turned off (no row = the default). */
  private async isOn(userId: string): Promise<boolean> {
    const rows = await db
      .select({ on: notificationSettings.weeklyDigest })
      .from(notificationSettings)
      .where(eq(notificationSettings.userId, userId))
      .limit(1);
    return rows.at(0)?.on ?? true;
  }

  /** The connected Google address, if Gmail sending is allowed. */
  private async mailbox(userId: string): Promise<string | null> {
    const account = await this.google.connectedAccount(userId);
    return account?.scopes.includes(GOOGLE_SCOPES.gmailSend) ? account.email : null;
  }

  private async send(
    userId: string,
    to: string,
    digest: ComposedDigest,
  ): Promise<DigestPreviewResponse> {
    const entry = await this.email.send({
      userId,
      to,
      subject: digest.subject,
      text: digest.text,
      html: digest.html,
      kind: 'digest',
    });
    this.logger.log(`Weekly digest sent (week ${digest.week.isoWeek}, log ${entry.id})`);
    return {
      week: digest.week,
      ...digest.stats,
      sentTo: to,
      emailLogId: entry.id,
    };
  }
}
