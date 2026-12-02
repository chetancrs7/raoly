import { randomBytes } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';
import { z } from 'zod';

import { REDIS_CLIENT } from '../redis';

/** Long enough to read a consent screen, short enough not to linger. */
const TTL_SECONDS = 10 * 60;

const zStateEntry = z.object({ userId: z.string(), returnTo: z.string() });
export type GoogleStateEntry = z.infer<typeof zStateEntry>;

/**
 * Single-use CSRF tokens for the connect flow, in Redis with a 10-minute TTL
 * (`google-oauth-state:{token}`). Redis rather than memory: an API restart or
 * a second instance doesn't break a flow in progress. The token is the whole
 * `state` sent to Google; the user and the return path stay here, so neither
 * can be tampered with on the way.
 */
@Injectable()
export class GoogleStateService {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  private key(token: string) {
    return `google-oauth-state:${token}`;
  }

  async issue(entry: GoogleStateEntry): Promise<string> {
    const token = randomBytes(24).toString('base64url');
    await this.redis.set(this.key(token), JSON.stringify(entry), 'EX', TTL_SECONDS);
    return token;
  }

  /** GETDEL, so it's valid once. Null when unknown, expired or already used. */
  async consume(token: string): Promise<GoogleStateEntry | null> {
    if (!/^[\w-]{1,64}$/.test(token)) return null;
    const raw = await this.redis.getdel(this.key(token));
    if (raw === null) return null;
    try {
      const parsed = zStateEntry.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }
}
