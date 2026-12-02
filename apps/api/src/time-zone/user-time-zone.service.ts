import { Inject, Injectable, Logger } from '@nestjs/common';
import type Redis from 'ioredis';

import { REDIS_CLIENT } from '../redis';

/** Sent by the web app on every write (`Intl…resolvedOptions().timeZone`). */
export const TIME_ZONE_HEADER = 'x-time-zone';

const KNOWN_FOR_MS = 10 * 60_000;

/** A real IANA zone name, e.g. "Indian/Mauritius". */
export function isTimeZone(value: string): boolean {
  if (value.length === 0 || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/**
 * Each user's time zone, as last reported by their browser, in Redis
 * (`user-tz:{userId}`, no expiry). Background work has no browser to ask, and
 * a due date only means a calendar day in some zone: Google Tasks wants that
 * day, not an instant.
 */
@Injectable()
export class UserTimeZoneService {
  private readonly logger = new Logger(UserTimeZoneService.name);
  /**
   * What this process last stored per user, to skip identical writes. Kept
   * for 10 minutes only, so a key lost in Redis is written again soon.
   */
  private readonly known = new Map<string, { timeZone: string; at: number }>();

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  private key(userId: string) {
    return `user-tz:${userId}`;
  }

  /** Best-effort: a failure is logged, never thrown into the request. */
  async remember(userId: string, timeZone: string): Promise<void> {
    if (!isTimeZone(timeZone)) return;
    const last = this.known.get(userId);
    if (last?.timeZone === timeZone && Date.now() - last.at < KNOWN_FOR_MS) return;
    try {
      await this.redis.set(this.key(userId), timeZone);
      this.known.set(userId, { timeZone, at: Date.now() });
    } catch (err) {
      this.logger.warn(
        `Couldn’t store the time zone: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  /** The user's zone, or UTC if no browser has told us yet. */
  async get(userId: string): Promise<string> {
    const stored = await this.redis.get(this.key(userId));
    return stored && isTimeZone(stored) ? stored : 'UTC';
  }
}
