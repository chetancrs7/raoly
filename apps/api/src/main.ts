import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Redis } from 'ioredis';
import { Pool } from 'pg';

import { AppModule } from './app.module';
import { env } from './env';

const logger = new Logger('Bootstrap');

// One-shot reachability checks. Failures are warnings so the API still boots
// without Docker running. Real connection wiring comes in a later branch.
async function checkDatabase(): Promise<void> {
  const pool = new Pool({ connectionString: env.DATABASE_URL, connectionTimeoutMillis: 2000 });
  try {
    await pool.query('SELECT 1');
    logger.log('DB reachable');
  } catch {
    logger.warn('DB not reachable — continuing (docker compose up?)');
  } finally {
    await pool.end();
  }
}

async function checkRedis(): Promise<void> {
  const redis = new Redis(env.REDIS_URL, {
    lazyConnect: true,
    connectTimeout: 2000,
    maxRetriesPerRequest: 0,
    retryStrategy: () => null,
  });
  redis.on('error', () => {
    // Reported by the catch below; swallow the event so it isn't logged as unhandled.
  });
  try {
    await redis.connect();
    await redis.ping();
    logger.log('Redis reachable');
  } catch {
    logger.warn('Redis not reachable — continuing');
  } finally {
    redis.disconnect();
  }
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: 'http://localhost:3000' });

  await Promise.all([checkDatabase(), checkRedis()]);

  await app.listen(env.PORT);
  logger.log(`API listening on http://localhost:${env.PORT}`);
}

void bootstrap();
