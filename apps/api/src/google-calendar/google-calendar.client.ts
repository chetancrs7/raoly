import { auth, calendar, type calendar_v3 } from '@googleapis/calendar';
import { Injectable } from '@nestjs/common';

import { GoogleApiService } from '../google';

export type GoogleEvent = calendar_v3.Schema$Event;
export type GoogleCalendarListEntry = calendar_v3.Schema$CalendarListEntry;
export type GoogleCalendarApi = calendar_v3.Calendar;

/** A slow Google must not hang a sync. */
const TIMEOUT_MS = 20_000;
/** Google's per-page maximum for events; calendar lists cap at 250. */
const EVENTS_PAGE = 2500;
const CALENDARS_PAGE = 250;

/** Google Calendar for one user, with a valid token from GoogleApiService. */
@Injectable()
export class GoogleCalendarClient {
  constructor(private readonly google: GoogleApiService) {}

  async forUser(userId: string): Promise<GoogleCalendarApi> {
    const token = await this.google.getAccessToken(userId);
    const oauth = new auth.OAuth2();
    oauth.setCredentials({ access_token: token });
    return calendar({
      version: 'v3',
      auth: oauth,
      timeout: TIMEOUT_MS,
      fetchImplementation: (input, init) => fetch(input, init),
    });
  }
}

/** Every calendar in the user's list (hidden ones left out), following pages. */
export async function listCalendars(api: GoogleCalendarApi): Promise<GoogleCalendarListEntry[]> {
  const out: GoogleCalendarListEntry[] = [];
  let pageToken: string | undefined;
  do {
    const res = await api.calendarList.list({
      maxResults: CALENDARS_PAGE,
      showHidden: false,
      pageToken,
    });
    out.push(...(res.data.items ?? []));
    pageToken = res.data.nextPageToken ?? undefined;
  } while (pageToken);
  return out;
}

/**
 * Every event of one calendar overlapping [from, to), recurring ones
 * expanded into instances (`singleEvents`, which `orderBy: startTime` also
 * needs), following pages.
 */
export async function listEvents(
  api: GoogleCalendarApi,
  calendarId: string,
  from: Date,
  to: Date,
): Promise<GoogleEvent[]> {
  const out: GoogleEvent[] = [];
  let pageToken: string | undefined;
  do {
    const res = await api.events.list({
      calendarId,
      timeMin: from.toISOString(),
      timeMax: to.toISOString(),
      singleEvents: true,
      orderBy: 'startTime',
      showDeleted: false,
      maxResults: EVENTS_PAGE,
      pageToken,
    });
    out.push(...(res.data.items ?? []));
    pageToken = res.data.nextPageToken ?? undefined;
  } while (pageToken);
  return out;
}
