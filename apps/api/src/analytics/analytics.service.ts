import { Injectable, Logger } from '@nestjs/common';
import type {
  CommitActivityQuery,
  CommitActivityResponse,
  TimeHeatmapQuery,
  TimeHeatmapResponse,
} from '@pm/shared';

import { pgErrorCode } from '../common/db/pg-error';
import { isTimeZone, UserTimeZoneService } from '../time-zone';
import { AnalyticsRepository } from './analytics.repository';

/** Postgres: "time zone … not recognized" (a zone ICU knows but its tz database doesn't). */
const PG_INVALID_PARAMETER = '22023';

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(
    private readonly repo: AnalyticsRepository,
    private readonly zones: UserTimeZoneService,
  ) {}

  /**
   * Empty unless GitHub is connected: commits synced before a disconnect stay
   * in the database but aren't shown. Days follow the user's own time zone,
   * as on the project GitHub tab.
   */
  async commits(userId: string, q: CommitActivityQuery): Promise<CommitActivityResponse> {
    if (!(await this.repo.hasGithub(userId))) {
      return { days: [], projects: [], cells: [], max: 0, total: 0 };
    }
    const timeZone = await this.zones.get(userId);
    return this.withZone(timeZone, (tz) => this.repo.commitActivity(userId, q.days, tz)).then(
      (r) => r.result,
    );
  }

  /**
   * In the zone asked for; without one, the user's stored zone. A name that
   * isn't a real IANA zone never reaches SQL: it falls back to UTC, with a
   * warning, and the response says which zone was used.
   */
  async timeHeatmap(userId: string, q: TimeHeatmapQuery): Promise<TimeHeatmapResponse> {
    let timeZone: string;
    if (q.timezone === undefined || q.timezone === '') {
      timeZone = await this.zones.get(userId);
    } else if (isTimeZone(q.timezone)) {
      timeZone = q.timezone;
    } else {
      this.logger.warn(`Unknown time zone "${q.timezone}"; using UTC`);
      timeZone = 'UTC';
    }
    const { result, zone } = await this.withZone(timeZone, (tz) =>
      this.repo.timeHeatmap(userId, q.weeks, tz),
    );
    return { ...result, timezone: zone };
  }

  /** Runs `query` in `timeZone`, or again in UTC if Postgres doesn't know the zone. */
  private async withZone<T>(
    timeZone: string,
    query: (tz: string) => Promise<T>,
  ): Promise<{ result: T; zone: string }> {
    try {
      return { result: await query(timeZone), zone: timeZone };
    } catch (err) {
      // Drizzle wraps the driver error; pgErrorCode reads the code from either level.
      if (timeZone === 'UTC' || pgErrorCode(err) !== PG_INVALID_PARAMETER) throw err;
      this.logger.warn(`Postgres doesn't know the time zone "${timeZone}"; using UTC`);
      return { result: await query('UTC'), zone: 'UTC' };
    }
  }
}
