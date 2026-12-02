import { auth, calendar, type calendar_v3 } from '@googleapis/calendar';
import { Injectable } from '@nestjs/common';

import { GoogleApiService } from '../google';

export type GoogleEvent = calendar_v3.Schema$Event;

/** A slow Google must not hang a sync. */
const TIMEOUT_MS = 20_000;
/** Google's per-page maximum. */
const PAGE_SIZE = 2500;

/** The user's primary Google Calendar, with a valid token from GoogleApiService. */
@Injectable()
export class GoogleCalendarClient {
  constructor(private readonly google: GoogleApiService) {}

  /**
   * Every event overlapping [from, to) on the primary calendar, recurring
   * ones expanded into instances (`singleEvents`, which `orderBy: startTime`
   * also needs). Pages until Google stops sending a page token.
   */
  async listEvents(userId: string, from: Date, to: Date): Promise<GoogleEvent[]> {
    const token = await this.google.getAccessToken(userId);
    const oauth = new auth.OAuth2();
    oauth.setCredentials({ access_token: token });
    const api = calendar({
      version: 'v3',
      auth: oauth,
      timeout: TIMEOUT_MS,
      fetchImplementation: (input, init) => fetch(input, init),
    });

    const events: GoogleEvent[] = [];
    let pageToken: string | undefined;
    do {
      const res = await api.events.list({
        calendarId: 'primary',
        timeMin: from.toISOString(),
        timeMax: to.toISOString(),
        singleEvents: true,
        orderBy: 'startTime',
        maxResults: PAGE_SIZE,
        pageToken,
      });
      events.push(...(res.data.items ?? []));
      pageToken = res.data.nextPageToken ?? undefined;
    } while (pageToken);
    return events;
  }
}
