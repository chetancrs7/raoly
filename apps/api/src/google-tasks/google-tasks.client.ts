import { auth, tasks, type tasks_v1 } from '@googleapis/tasks';
import { Injectable } from '@nestjs/common';

import { GoogleApiService } from '../google';

export { googleErrorMessage, googleStatus } from '../google/google-errors';

export type GoogleTask = tasks_v1.Schema$Task;
export type GoogleTasksApi = tasks_v1.Tasks;

/** A slow Google must not hang a sync. */
const TIMEOUT_MS = 15_000;

/**
 * A Google Tasks API client for one user, with a valid access token from
 * GoogleApiService (which refreshes it when needed). Uses Node's built-in
 * fetch rather than the SDK's default of loading node-fetch.
 */
@Injectable()
export class GoogleTasksClient {
  constructor(private readonly google: GoogleApiService) {}

  async forUser(userId: string): Promise<GoogleTasksApi> {
    const token = await this.google.getAccessToken(userId);
    const oauth = new auth.OAuth2();
    oauth.setCredentials({ access_token: token });
    return tasks({
      version: 'v1',
      auth: oauth,
      timeout: TIMEOUT_MS,
      fetchImplementation: (input, init) => fetch(input, init),
    });
  }
}
