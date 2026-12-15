import { Inject, Injectable } from '@nestjs/common';
import { db, sql } from '@pm/db';
import type { HealthCheck, HealthDeep } from '@pm/shared';
import type Redis from 'ioredis';

import { APP_VERSION } from '../common/app-version';
import { withTimeout } from '../common/with-timeout';
import { REDIS_CLIENT } from '../redis';

export const CHECK_TIMEOUT_MS = 2_000;

async function probe(run: () => Promise<unknown>): Promise<HealthCheck> {
  const start = Date.now();
  try {
    await withTimeout(run(), CHECK_TIMEOUT_MS);
    return { ok: true, latencyMs: Date.now() - start, error: null };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message.slice(0, 200) : 'unknown error',
    };
  }
}

/**
 * The deep health check: Postgres and Redis, each with a 2s timeout. /health
 * (AppController) stays the instant, dependency-free one Docker polls.
 */
@Injectable()
export class HealthService {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async deep(): Promise<HealthDeep> {
    const [database, redis] = await Promise.all([
      probe(() => db.execute(sql`SELECT 1`)),
      probe(() => this.redis.ping()),
    ]);

    return {
      status: database.ok && redis.ok ? 'ok' : database.ok || redis.ok ? 'degraded' : 'down',
      checks: { database, redis },
      version: APP_VERSION,
      uptimeSeconds: Math.floor(process.uptime()),
    };
  }
}
