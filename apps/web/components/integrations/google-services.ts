import { GOOGLE_SCOPES, type GoogleConnectError, type GoogleScope } from '@pm/shared';

import {
  type BrandLogo,
  GmailLogo,
  GoogleCalendarLogo,
  GoogleDriveLogo,
  GoogleTasksLogo,
} from './brand-logos';

/** Settings.html integration cards, for the Google services one connection covers. */
export interface GoogleService {
  key: string;
  name: string;
  /** The design's one-line mode, e.g. "Send-only". */
  mode: string;
  logo: BrandLogo;
  bullets: string[];
  scope: GoogleScope;
  /** Built and running: the chip's label when access is granted. Not set: coming soon. */
  liveLabel?: string;
  /** The card's own action when granted. */
  action?: 'syncTasks' | 'sendTestEmail';
  /** A second scope some of it needs; without it the card says what to do. */
  extraScope?: { scope: GoogleScope; label: string; hint: string };
}

export const GOOGLE_SERVICES: readonly GoogleService[] = [
  {
    key: 'calendar',
    name: 'Google Calendar',
    mode: 'Read events + create time blocks',
    logo: GoogleCalendarLogo,
    bullets: [
      'Events on the dashboard and calendar view',
      'Drag a task onto the calendar to block time',
    ],
    scope: GOOGLE_SCOPES.calendar,
    liveLabel: 'Syncing',
    extraScope: {
      scope: GOOGLE_SCOPES.calendarEvents,
      label: 'Read-only',
      hint: 'Reconnect to allow time blocks',
    },
  },
  {
    key: 'tasks',
    name: 'Google Tasks',
    mode: 'One-way sync · Raoly → Google',
    logo: GoogleTasksLogo,
    bullets: [
      'Each project becomes a Google Tasks list',
      'Due dates and completion pushed on save',
      'Edits in Google Tasks are not pulled back',
      'Deleting a task here leaves it in Google',
    ],
    scope: GOOGLE_SCOPES.tasks,
    liveLabel: 'Syncing on save',
    action: 'syncTasks',
  },
  {
    key: 'gmail',
    name: 'Gmail',
    mode: 'Send-only',
    logo: GmailLogo,
    bullets: [
      'Sends from your Gmail, only what you ask for',
      'Plain weekly digest, Sundays 18:00 unless you pick another time (Settings → Notifications)',
      'Overdue-task reminders (soon)',
    ],
    scope: GOOGLE_SCOPES.gmailSend,
    liveLabel: 'Ready to send',
    action: 'sendTestEmail',
  },
  {
    key: 'drive',
    name: 'Google Drive',
    mode: 'Read-only · attach and search',
    logo: GoogleDriveLogo,
    bullets: [
      'Attach Drive files to projects and tasks',
      'Browse a folder or search by name',
      'Search inside attached files by meaning (Search, with a Gemini key)',
    ],
    scope: GOOGLE_SCOPES.drive,
    liveLabel: 'Ready to attach',
  },
];

/** What to tell the user for each `?error=` the callback can send back. */
export const CONNECT_ERROR_MESSAGES: Record<GoogleConnectError, string> = {
  access_denied: 'You cancelled at Google. Nothing was connected.',
  oauth_failed: 'Google didn’t finish connecting. Try again.',
  state_expired: 'That connect link expired or was already used. Connect again.',
  session_mismatch:
    'Google came back to a different Raoly account than the one that started. Connect again.',
  no_refresh_token: 'Google didn’t grant offline access. Try connecting again.',
  exchange_failed: 'Couldn’t finish connecting to Google. Try again.',
};
