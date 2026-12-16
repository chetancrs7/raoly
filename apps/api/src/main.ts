// Side-effect import first: loads apps/api/.env before anything else is
// evaluated. @pm/db reads DATABASE_URL when its module loads, so .env must be
// in process.env by then.
import './env';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule } from '@nestjs/swagger';
import { toNodeHandler } from 'better-auth/node';
import { Redis } from 'ioredis';
import { Logger as PinoLogger } from 'nestjs-pino';
import { Pool } from 'pg';

import { AppModule } from './app.module';
import { auth } from './auth';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { env } from './env';
import { buildOpenApiDocument } from './swagger';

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
  // BetterAuth reads the raw request body itself, so Nest's global body parser
  // is off; it is re-enabled below, after the auth handler.
  // Nest types its options as a class, but the documented API takes a plain object.
  // bufferLogs: Nest's startup lines wait for pino instead of printing in Nest's own format.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
    bufferLogs: true,
  });

  // Every Logger (Nest's and new Logger(Name) in services) now writes through
  // pino: JSON lines in production, pino-pretty in dev (logging/logging.module.ts).
  app.useLogger(app.get(PinoLogger));

  // CORS — credential mode for cross-origin cookie auth
  app.enableCors({ origin: env.CORS_ORIGIN, credentials: true });

  // Every error from a Nest route leaves as the ApiError envelope.
  app.useGlobalFilters(new AllExceptionsFilter());

  // Mount BetterAuth first — it owns everything under /api/auth.
  // A plain prefix, not '/api/auth/*splat': with a wildcard, Express 5 makes
  // the whole path req.baseUrl, and better-call then rebuilds the URL without
  // its query string, so the OAuth callback loses ?state=…&code=….
  app.use('/api/auth', toNodeHandler(auth));

  // Body parsing for every other Nest route.
  app.useBodyParser('json');
  app.useBodyParser('urlencoded', { extended: true });

  // API docs, dev only: the spec isn't served in production. The committed
  // openapi.json (pnpm openapi:generate) is built from the same document.
  if (env.NODE_ENV !== 'production') {
    SwaggerModule.setup('api/docs', app, buildOpenApiDocument(app), {
      jsonDocumentUrl: 'api/docs-json',
    });
  }

  await Promise.all([checkDatabase(), checkRedis()]);

  await app.listen(env.PORT);
  logger.log(`API listening on http://localhost:${env.PORT}`);
}

void bootstrap();
