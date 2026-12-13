import { Injectable } from '@nestjs/common';
import type { DigestWeek } from '@pm/shared';

import { RetroSummaryService } from '../ai';
import { env } from '../env';
import { GoogleCalendarRepository } from '../google-calendar';
import { isMeeting } from '../meeting-prep/meeting-prep.service';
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
 * Monday 00:00 around `at` (a scheduled send passes coveredWeekAt). A
 * preview mid-week shows the week so far.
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

/** When a user's digest goes out: ISO weekday (1 = Monday … 7 = Sunday) and local hour. */
export interface DigestSchedule {
  day: number;
  hour: number;
}

/** ISO weekday (1–7) → JS weekday (0 = Sunday … 6). */
const jsWeekday = (isoDay: number) => isoDay % 7;

/** The next scheduled send after `at`, in the zone. */
export function nextDigestAt(at: Date, timeZone: string, schedule: DigestSchedule): Date {
  const today = civilDate(at, timeZone);
  const days = (jsWeekday(schedule.day) - localParts(at, timeZone).weekday + 7) % 7;
  const candidate = zonedMidnight(addCivilDays(today, days), timeZone, schedule.hour);
  return candidate > at
    ? candidate
    : zonedMidnight(addCivilDays(today, days + 7), timeZone, schedule.hour);
}

/** Whether `at` is in the send hour (e.g. Sunday 18:xx) in the zone. */
export function isDigestHour(at: Date, timeZone: string, schedule: DigestSchedule): boolean {
  const p = localParts(at, timeZone);
  return p.weekday === jsWeekday(schedule.day) && p.hour === schedule.hour;
}

/**
 * A moment in the week a scheduled digest covers. Sent on a Sunday, that's
 * the week ending that night (the default, Sunday 18:00); sent any other day,
 * it's the last full week, Monday to Sunday, so a Monday-morning digest isn't
 * about a week that has barely started.
 */
export function coveredWeekAt(at: Date, timeZone: string): Date {
  return localParts(at, timeZone).weekday === 0 ? at : new Date(at.getTime() - 7 * DAY_MS);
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
    private readonly retro: RetroSummaryService,
  ) {}

  /**
   * `weekOf` picks the week summarised (default: the one around `now`); the
   * overdue list and the next 7 days of meetings are always as of `now`.
   */
  async compose(
    userId: string,
    timeZone: string,
    now = new Date(),
    weekOf = now,
  ): Promise<ComposedDigest> {
    const { fromAt, toAt, ...week } = digestWeek(weekOf, timeZone);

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
