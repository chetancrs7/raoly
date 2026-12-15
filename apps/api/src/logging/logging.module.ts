import type { IncomingMessage, ServerResponse } from 'node:http';

import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';

import { env } from '../env';

const isProd = env.NODE_ENV === 'production';

/** Request paths not worth a log line: Docker's healthcheck hits /health every 15s. */
const QUIET_PATHS = new Set(['/health', '/health/deep']);

/** Query parameters that carry secrets (OAuth codes and state, tokens). */
const SECRET_QUERY = /([?&](?:code|state|token|access_token|id_token|refresh_token)=)[^&]*/gi;

function pathOf(url: string | undefined): string {
  return (url ?? '').split('?')[0] ?? '';
}

/**
 * Structured logging with pino (nestjs-pino).
 *  - Production: one JSON object per line on stdout. Docker keeps it, rotated
 *    by the logging options in docker-compose.prod.yml.
 *  - Development: pino-pretty, one coloured line per entry.
 *
 * Every `new Logger(Name)` from @nestjs/common goes through pino once main.ts
 * calls app.useLogger. Request logs keep method, path, user agent, status and
 * responseTime (ms); headers and bodies are never logged, and the redact paths
 * below catch them if a serializer ever starts to. /api/auth/* is answered by
 * BetterAuth before Nest's middleware runs, so sign-in requests aren't logged.
 */
@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        level: isProd ? 'info' : 'debug',

        transport: isProd
          ? undefined
          : {
              target: 'pino-pretty',
              options: {
                singleLine: true,
                colorize: true,
                translateTime: 'HH:MM:ss.l',
                ignore: 'pid,hostname,service,env,reqId',
              },
            },

        autoLogging: {
          ignore: (req: IncomingMessage) => QUIET_PATHS.has(pathOf(req.url)),
        },

        // 5xx (and thrown errors) at error level, so `"level":"error"` finds them.
        customLogLevel: (_req: IncomingMessage, res: ServerResponse, err?: Error) =>
          err || res.statusCode >= 500 ? 'error' : 'info',

        redact: {
          paths: [
            'req.headers.authorization',
            'req.headers.cookie',
            'req.headers["x-ingest-secret"]',
            'req.body.password',
            'req.body.token',
            'req.body.otp',
            'req.body.code',
            'res.headers["set-cookie"]',
          ],
          censor: '[REDACTED]',
        },

        formatters: {
          level: (label: string) => ({ level: label }),
          bindings: (bindings: Record<string, unknown>) => ({
            pid: bindings.pid,
            service: 'pm-api',
            env: env.NODE_ENV,
          }),
        },

        serializers: {
          req: (req: { method?: string; url?: string; headers: Record<string, unknown> }) => ({
            method: req.method,
            url: (req.url ?? '').replace(SECRET_QUERY, '$1[REDACTED]'),
            userAgent: req.headers['user-agent'],
            contentLength: req.headers['content-length'],
          }),
          res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
        },
      },
    }),
  ],
})
export class LoggingModule {}
