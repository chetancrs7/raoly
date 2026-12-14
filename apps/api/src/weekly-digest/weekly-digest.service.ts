import { ForbiddenException, Inject, Injectable, Logger } from '@nestjs/common';
import {
  type ApiError,
  type DigestPreviewResponse,
  type DigestSettings,
  GOOGLE_SCOPES,
} from '@pm/shared';
import type Redis from 'ioredis';

import { EmailService } from '../email';
import { GoogleApiService } from '../google';
import { PreferencesService } from '../preferences';
import { REDIS_CLIENT } from '../redis';
import {
  type ComposedDigest,
  coveredWeekAt,
  DigestComposerService,
  type DigestSchedule,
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
 * address through EmailService (kind `digest`), and each user's schedule
 * (preferences: on/off, day and hour, default Sunday 18:00, in the pinned
 * zone or the browser's). A scheduled send happens once per covered ISO week
 * (Redis `digest:{userId}:{isoWeek}`, claimed before sending); previews
 * don't count.
 */
@Injectable()
export class WeeklyDigestService {
  private readonly logger = new Logger(WeeklyDigestService.name);

  constructor(
    private readonly composer: DigestComposerService,
    private readonly email: EmailService,
    private readonly google: GoogleApiService,
    private readonly data: DigestDataRepository,
    private readonly preferences: PreferencesService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  /** Send this week's digest now, whatever the switch and schedule say. 403 without Gmail. */
  async preview(userId: string, now = new Date()): Promise<DigestPreviewResponse> {
    const to = await this.mailbox(userId);
    if (!to) throw forbidden('Connect Google and allow Gmail to get the digest.');
    const { timeZone } = await this.zoneAndSchedule(userId);
    const digest = await this.composer.compose(userId, timeZone, now);
    return this.send(userId, to, digest);
  }

  /**
   * The scheduled path, for one user: only when the switch is on, Gmail is
   * allowed, it's their send hour (default Sunday 18:xx) in their zone, and
   * the covered week's digest hasn't gone out. Throws if sending fails (the
   * week stays unclaimed; the next hourly run is outside the send hour, but a
   * later week still works).
   */
  async sendIfDue(userId: string, now = new Date()): Promise<ScheduledOutcome> {
    const { enabled, timeZone, schedule } = await this.zoneAndSchedule(userId);
    if (!enabled) return 'off';
    const to = await this.mailbox(userId);
    if (!to) return 'no_gmail';
    if (!isDigestHour(now, timeZone, schedule)) return 'not_due';

    // Claim the covered week first: of two runs, only one composes and sends.
    // Keyed by the week covered, so moving the day can't send a week twice.
    const weekOf = coveredWeekAt(now, timeZone);
    const key = `digest:${userId}:${digestWeek(weekOf, timeZone).isoWeek}`;
    const claimed = await this.redis.set(key, 'sending', 'EX', SENT_MARK_TTL_S, 'NX');
    if (claimed !== 'OK') return 'already_sent';
    try {
      const sent = await this.send(
        userId,
        to,
        await this.composer.compose(userId, timeZone, now, weekOf),
      );
      await this.redis.set(key, sent.emailLogId, 'EX', SENT_MARK_TTL_S);
      return 'sent';
    } catch (err) {
      await this.redis.del(key);
      throw err;
    }
  }

  async settings(userId: string, now = new Date()): Promise<DigestSettings> {
    const [{ enabled, timeZone, pinned, schedule }, lastSent] = await Promise.all([
      this.zoneAndSchedule(userId),
      this.data.lastDigestAt(userId),
    ]);
    return {
      timeZone,
      timeZonePinned: pinned,
      nextSendAt: enabled ? nextDigestAt(now, timeZone, schedule).toISOString() : null,
      lastSentAt: lastSent?.toISOString() ?? null,
    };
  }

  /** The switch, the zone the schedule follows, and the day and hour. */
  private async zoneAndSchedule(userId: string): Promise<{
    enabled: boolean;
    timeZone: string;
    pinned: boolean;
    schedule: DigestSchedule;
  }> {
    const prefs = await this.preferences.get(userId);
    const { timeZone, pinned } = await this.preferences.digestTimeZone(prefs);
    return {
      enabled: prefs.digestEnabled,
      timeZone,
      pinned,
      schedule: { day: prefs.digestDay, hour: prefs.digestHour },
    };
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
