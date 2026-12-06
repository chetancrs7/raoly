import type { DigestWeek } from '@pm/shared';

import { EMAIL_BRAND, escapeHtml, renderEmailShell } from '../email/email-shell';
import type { DigestTask, ProjectTime } from './digest-data.repository';
import { formatIn } from './zoned-time';

export interface DigestStats {
  totalMinutes: number;
  billableMinutes: number;
  completedTaskCount: number;
  overdueTaskCount: number;
  upcomingMeetingCount: number;
}

export interface DigestContent {
  week: DigestWeek;
  timeZone: string;
  stats: DigestStats;
  projects: ProjectTime[];
  completed: DigestTask[];
  overdue: DigestTask[];
  meetings: { title: string; startsAt: Date }[];
  /** The web app, for the "Open Raoly" link. */
  appUrl: string;
  /** The AI's weekly reflection, shown first; null when AI is off or failed. */
  aiSummary?: string | null;
}

export interface RenderedDigest {
  subject: string;
  text: string;
  html: string;
}

/** "12h 30m", "45m", "0m". */
export function formatHours(minutes: number): string {
  if (minutes < 60) return `${String(minutes)}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${String(h)}h` : `${String(h)}h ${String(m)}m`;
}

const HEX = /^#[0-9a-f]{6}$/i;
const NEUTRAL_DOT = '#a1a1aa';

/**
 * The digest as an email: subject, plain text and HTML, from data already
 * gathered (no database here, so it's easy to test). Plain numbers and short
 * lists, Settings.html's "your week in numbers". The text part is written
 * as-is (text/plain needs no escaping); every user-written string in the
 * HTML goes through escapeHtml, and colours must be #rrggbb.
 */
export function renderDigest(c: DigestContent): RenderedDigest {
  const { week, stats } = c;
  const quiet = stats.totalMinutes === 0 && stats.completedTaskCount === 0;
  const subject = quiet
    ? `Your week, ${week.label}: a quiet one`
    : `Your week, ${week.label}: ${formatHours(stats.totalMinutes)} tracked, ${String(stats.completedTaskCount)} done`;
  const top = c.projects.at(0);
  const when = (d: Date) =>
    formatIn(d, c.timeZone, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  const more = (count: number, shown: number) => (count > shown ? count - shown : 0);

  // ── Plain text ──────────────────────────────────────────────────────────
  const t: string[] = [`Your week · ${week.label}`, ''];
  if (c.aiSummary) t.push('— Weekly reflection —', c.aiSummary, '', '— Numbers —');
  t.push(
    `Time tracked: ${formatHours(stats.totalMinutes)} (${formatHours(stats.billableMinutes)} billable)`,
    `Tasks completed: ${String(stats.completedTaskCount)}`,
    `Tasks overdue: ${String(stats.overdueTaskCount)}`,
    `Meetings in the next 7 days: ${String(stats.upcomingMeetingCount)}`,
  );
  if (top) t.push('', `Top project: ${top.name} (${formatHours(top.minutes)})`);
  const textList = (title: string, lines: string[], extra: number) => {
    if (lines.length === 0) return;
    t.push('', `${title}:`, ...lines);
    if (extra > 0) t.push(`  …and ${String(extra)} more`);
  };
  textList(
    'Time by project',
    c.projects.map((p) => `- ${p.name}: ${formatHours(p.minutes)}`),
    0,
  );
  textList(
    'Completed',
    c.completed.map((x) => `- ${x.title} (${x.projectName})`),
    more(stats.completedTaskCount, c.completed.length),
  );
  textList(
    'Overdue',
    c.overdue.map((x) => `- ${x.title} (${x.projectName})`),
    more(stats.overdueTaskCount, c.overdue.length),
  );
  textList(
    'Coming up',
    c.meetings.map((m) => `- ${when(m.startsAt)} ${m.title}`),
    more(stats.upcomingMeetingCount, c.meetings.length),
  );
  t.push('', `Open ${EMAIL_BRAND}: ${c.appUrl}`, '', `Times are in ${c.timeZone}.`);

  // ── HTML ────────────────────────────────────────────────────────────────
  const h: string[] = [];
  if (c.aiSummary) {
    h.push(
      `<div style="margin:0 0 20px;padding:14px 16px;background:#eef2ff;border-left:3px solid #4f46e5;border-radius:6px;">
<div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;color:#4f46e5;margin:0 0 6px;">Weekly reflection</div>
<div style="font-size:14px;line-height:1.6;color:#312e81;">${escapeHtml(c.aiSummary).replace(/\n/g, '<br/>')}</div>
</div>`,
    );
  }
  h.push(
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;"><tr>',
    statCell(
      'Tracked',
      formatHours(stats.totalMinutes),
      `${formatHours(stats.billableMinutes)} billable`,
      '#4f46e5',
    ),
    statCell('Completed', String(stats.completedTaskCount), 'tasks', '#15803d'),
    statCell(
      'Overdue',
      String(stats.overdueTaskCount),
      'tasks',
      stats.overdueTaskCount > 0 ? '#b91c1c' : '#71717a',
    ),
    statCell('Meetings', String(stats.upcomingMeetingCount), 'next 7 days', '#b45309'),
    '</tr></table>',
  );
  if (top) {
    h.push(
      `<p style="margin:0 0 16px;">Top project: <strong>${escapeHtml(top.name)}</strong> · ${formatHours(top.minutes)}</p>`,
    );
  }
  if (c.projects.length > 0) {
    h.push(
      section(
        'Time by project',
        c.projects.map(
          (p) =>
            `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${HEX.test(p.color ?? '') ? (p.color ?? NEUTRAL_DOT) : NEUTRAL_DOT};margin-right:8px;"></span>${escapeHtml(p.name)} <span style="color:#71717a;">· ${formatHours(p.minutes)}</span>`,
        ),
        0,
      ),
    );
  }
  h.push(
    section(
      'Completed',
      c.completed.map(
        (x) =>
          `${escapeHtml(x.title)} <span style="color:#a1a1aa;">· ${escapeHtml(x.projectName)}</span>`,
      ),
      more(stats.completedTaskCount, c.completed.length),
    ),
    section(
      'Overdue',
      c.overdue.map(
        (x) =>
          `<span style="color:#b91c1c;">${escapeHtml(x.title)}</span> <span style="color:#a1a1aa;">· ${escapeHtml(x.projectName)}</span>`,
      ),
      more(stats.overdueTaskCount, c.overdue.length),
      '#b91c1c',
    ),
    section(
      'Coming up',
      c.meetings.map(
        (m) =>
          `<span style="color:#71717a;">${escapeHtml(when(m.startsAt))}</span> ${escapeHtml(m.title)}`,
      ),
      more(stats.upcomingMeetingCount, c.meetings.length),
    ),
  );
  if (quiet) {
    h.push('<p style="margin:0 0 16px;color:#71717a;">Nothing tracked or completed this week.</p>');
  }
  h.push(
    `<p style="margin:8px 0 0;"><a href="${escapeHtml(c.appUrl)}" style="color:#4f46e5;">Open ${EMAIL_BRAND} →</a></p>`,
    `<p style="margin:12px 0 0;font-size:12px;color:#a1a1aa;">Times are in ${escapeHtml(c.timeZone)}. Turn this off in Settings → Notifications.</p>`,
  );

  return {
    subject,
    text: t.join('\n'),
    html: renderEmailShell({ title: `Your week · ${week.label}`, body: h.join('\n') }),
  };
}

function statCell(label: string, value: string, hint: string, color: string): string {
  return `<td width="25%" style="padding:4px;vertical-align:top;"><div style="background:#f4f4f5;border-radius:10px;padding:12px 8px;text-align:center;">
<div style="font-size:11px;color:#71717a;text-transform:uppercase;letter-spacing:0.05em;">${escapeHtml(label)}</div>
<div style="font-size:20px;font-weight:600;color:${color};margin-top:4px;">${escapeHtml(value)}</div>
<div style="font-size:11px;color:#a1a1aa;margin-top:2px;">${escapeHtml(hint)}</div>
</div></td>`;
}

/** A titled list; `items` are already-escaped HTML. Nothing when empty. */
function section(title: string, items: string[], extra: number, color = '#18181b'): string {
  if (items.length === 0) return '';
  const rows = items.map((i) => `<li style="margin:0 0 4px;">${i}</li>`);
  if (extra > 0)
    rows.push(
      `<li style="margin:0 0 4px;color:#a1a1aa;list-style:none;">…and ${String(extra)} more</li>`,
    );
  return `<div style="font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;color:${color};margin:0 0 6px;">${escapeHtml(title)}</div>
<ul style="margin:0 0 16px;padding-left:20px;">${rows.join('')}</ul>`;
}
