import { Global, Inject, Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import Redis from 'ioredis';

import { env } from '../env';

/** Injection token for the shared ioredis client: `@Inject(REDIS_CLIENT) redis: Redis`. */
export const REDIS_CLIENT = Symbol('REDIS_CLIENT');

const logger = new Logger('Redis');

/**
 * One Redis connection for the whole API, injectable anywhere (@Global).
 *
 * `lazyConnect`: the socket opens on the first command, not at boot. Building
 * the OpenAPI document boots AppModule without a Redis server (CI); an eager
 * client would retry in the background and keep that process alive.
 */
@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      useFactory: () => {
        const client = new Redis(env.REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 3 });
        // Without a listener ioredis logs every reconnect failure as unhandled.
        client.on('error', (err: Error) => {
          logger.error(err.message);
        });
        return client;
      },
    },
  ],
  exports: [REDIS_CLIENT],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  /** Close the connection on app.close() so the process can exit. */
  async onApplicationShutdown() {
    if (this.redis.status === 'ready') await this.redis.quit();
    else this.redis.disconnect();
  }
}
