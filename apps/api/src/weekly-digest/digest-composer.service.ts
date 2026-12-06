import { Injectable } from '@nestjs/common';
import { DIGEST_SCHEDULE, type DigestWeek } from '@pm/shared';

import { RetroSummaryService } from '../ai';
import { env } from '../env';
import { GoogleCalendarRepository } from '../google-calendar';
import { isMeeting } from '../meeting-prep/meeting-prep.service';
import { UserTimeZoneService } from '../time-zone';
import { DigestDataRepository } from './digest-data.repository';
import { type DigestStats, renderDigest, type RenderedDigest } from './digest-render';
import {
  addCivilDays,
  civilDate,
  formatCivil,
  isoWeekKey,
  localParts,
  zonedMidnight,
} from './zoned-time';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Meetings listed in the email (the count is exact). */
const MEETINGS_SHOWN = 5;

export interface ComposedDigest extends RenderedDigest {
  week: DigestWeek;
  stats: DigestStats;
  /** The AI's weekly reflection at the top; null when AI is off or it failed. */
  aiSummary: string | null;
}

/**
 * The week a digest covers, in the user's zone: Monday 00:00 to the next
 * Monday 00:00 around `at`. Sent Sunday 18:00, that's the week ending that
 * night; a preview mid-week shows the week so far.
 */
export function digestWeek(at: Date, timeZone: string): DigestWeek & { fromAt: Date; toAt: Date } {
  const today = civilDate(at, timeZone);
  const monday = addCivilDays(today, -((localParts(at, timeZone).weekday + 6) % 7));
  const sunday = addCivilDays(monday, 6);
  const fromAt = zonedMidnight(monday, timeZone);
  const toAt = zonedMidnight(addCivilDays(monday, 7), timeZone);
  const sameYear = monday.getUTCFullYear() === sunday.getUTCFullYear();
  return {
    from: fromAt.toISOString(),
    to: toAt.toISOString(),
    label: `${formatCivil(monday, !sameYear)} – ${formatCivil(sunday, true)}`,
    isoWeek: isoWeekKey(monday),
    fromAt,
    toAt,
  };
}

/** The next scheduled send after `at`: Sunday 18:00 in the zone. */
export function nextDigestAt(at: Date, timeZone: string): Date {
  const today = civilDate(at, timeZone);
  const days = (DIGEST_SCHEDULE.weekday - localParts(at, timeZone).weekday + 7) % 7;
  const candidate = zonedMidnight(addCivilDays(today, days), timeZone, DIGEST_SCHEDULE.hour);
  return candidate > at
    ? candidate
    : zonedMidnight(addCivilDays(today, days + 7), timeZone, DIGEST_SCHEDULE.hour);
}

/** Whether `at` is in the send hour (Sunday 18:xx) in the zone. */
export function isDigestHour(at: Date, timeZone: string): boolean {
  const p = localParts(at, timeZone);
  return p.weekday === DIGEST_SCHEDULE.weekday && p.hour === DIGEST_SCHEDULE.hour;
}

/**
 * Gathers a user's week (in their time zone) and renders it: time tracked
 * (total, billable, per project), tasks completed this week, open tasks now
 * overdue, and meetings in the next 7 days (timed, with other people on
 * them, from the synced calendar). With AI on, a short reflection on those
 * numbers comes first.
 */
@Injectable()
export class DigestComposerService {
  constructor(
    private readonly data: DigestDataRepository,
    private readonly calendar: GoogleCalendarRepository,
    private readonly timeZones: UserTimeZoneService,
    private readonly retro: RetroSummaryService,
  ) {}

  async compose(userId: string, now = new Date()): Promise<ComposedDigest> {
    const timeZone = await this.timeZones.get(userId);
    const { fromAt, toAt, ...week } = digestWeek(now, timeZone);

    const [time, completed, overdue, events] = await Promise.all([
      this.data.timeByProject(userId, fromAt, toAt),
      this.data.completed(userId, fromAt, toAt),
      this.data.overdue(userId, now),
      this.calendar.listRange(userId, now, new Date(now.getTime() + 7 * DAY_MS)),
    ]);
    const meetings = events.filter((e) => isMeeting(e) && new Date(e.startsAt) >= now);

    const stats: DigestStats = {
      totalMinutes: time.total,
      billableMinutes: time.billable,
      completedTaskCount: completed.count,
      overdueTaskCount: overdue.count,
      upcomingMeetingCount: meetings.length,
    };
    // Best-effort: a week with nothing tracked or done gets no reflection, and
    // a failure (or AI being off) just leaves it out.
    const top = time.projects.at(0);
    const aiSummary =
      stats.totalMinutes > 0 || stats.completedTaskCount > 0
        ? await this.retro.generate({
            weekLabel: week.label,
            ...stats,
            topProject: top ? { name: top.name, minutes: top.minutes } : null,
          })
        : null;
    const rendered = renderDigest({
      week,
      timeZone,
      stats,
      projects: time.projects,
      completed: completed.items,
      overdue: overdue.items,
      meetings: meetings
        .slice(0, MEETINGS_SHOWN)
        .map((m) => ({ title: m.summary, startsAt: new Date(m.startsAt) })),
      appUrl: env.WEB_URL,
      aiSummary,
    });
    return { ...rendered, week, stats, aiSummary };
  }
}
