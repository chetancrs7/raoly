import { Inject, Injectable } from '@nestjs/common';
import { zTimerMode } from '@pm/shared';
import type Redis from 'ioredis';
import { z } from 'zod';

import { REDIS_CLIENT } from '../redis';

/** What Redis holds while a timer runs (`timer:{userId}`, JSON). */
const zActiveTimer = z.object({
  // A timer started before modes existed has none: it is a plain timer.
  mode: zTimerMode.default('timer'),
  projectId: z.string(),
  taskId: z.string().nullable(),
  description: z.string().nullable(),
  startedAt: z.string(),
});
export type ActiveTimer = z.infer<typeof zActiveTimer>;

/**
 * Timer state in Redis: one key per user, so a second timer is impossible.
 * Every operation is a single atomic Redis command; there is no
 * read-then-write window for two requests to race through. No TTL: a timer
 * left running for days is still there to stop, rather than silently lost.
 */
@Injectable()
export class TimerRepository {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  private key(userId: string) {
    return `timer:${userId}`;
  }

  async get(userId: string): Promise<ActiveTimer | null> {
    return parse(await this.redis.get(this.key(userId)));
  }

  /**
   * `SET key value NX GET` (Redis ≥ 7): stores the timer only if none exists
   * and returns the previous value in the same command. Of two racing starts,
   * exactly one wins; the other gets the winner's timer back.
   */
  async startIfAbsent(
    userId: string,
    timer: ActiveTimer,
  ): Promise<{ timer: ActiveTimer; alreadyRunning: boolean }> {
    const previous = await this.redis.set(this.key(userId), JSON.stringify(timer), 'NX', 'GET');
    const existing = parse(previous);
    return existing ? { timer: existing, alreadyRunning: true } : { timer, alreadyRunning: false };
  }

  /**
   * `GETDEL`: read and remove in one step. Of two racing stops, one gets the
   * timer and the other gets null, so a timer can't turn into two entries.
   */
  async take(userId: string): Promise<ActiveTimer | null> {
    return parse(await this.redis.getdel(this.key(userId)));
  }

  /** Put a taken timer back (stop failed to save its entry). No-op if a new one started. */
  async restore(userId: string, timer: ActiveTimer): Promise<void> {
    await this.redis.set(this.key(userId), JSON.stringify(timer), 'NX');
  }
}

/** A value that isn't a valid timer (hand-edited, old format) counts as no timer. */
function parse(raw: string | null): ActiveTimer | null {
  if (raw === null) return null;
  try {
    const parsed = zActiveTimer.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
