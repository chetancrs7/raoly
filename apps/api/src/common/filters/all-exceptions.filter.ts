import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { type ApiError, type ErrorCode, zApiError } from '@pm/shared';
import type { Response } from 'express';

/**
 * Normalizes every error thrown inside Nest into the ApiError envelope:
 * `{ "error": { "code", "message", "details"? } }`.
 *
 * - Already-shaped payloads (AuthGuard, ZodValidationPipe, services) pass through.
 * - Other HttpExceptions (e.g. Nest's own 404 for unknown routes) are mapped
 *   from their status code.
 * - Anything else is a 500 with a generic message; the real error is logged,
 *   never sent to the client.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') throw exception;
    const res = host.switchToHttp().getResponse<Response>();

    const { status, body } = this.toApiError(exception);
    res.status(status).json(body);
  }

  private toApiError(exception: unknown): { status: number; body: ApiError } {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const shaped = zApiError.safeParse(exception.getResponse());
      if (shaped.success) return { status, body: shaped.data };

      if (status >= 500) this.logger.error(exception.stack ?? exception.message);
      return {
        status,
        body: {
          error: {
            code: mapStatusToCode(status),
            message: status >= 500 ? 'Internal server error' : exception.message,
          },
        },
      };
    }

    this.logger.error(
      exception instanceof Error ? (exception.stack ?? exception.message) : String(exception),
    );
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      body: { error: { code: 'INTERNAL', message: 'Internal server error' } },
    };
  }
}

function mapStatusToCode(status: number): ErrorCode {
  switch (status) {
    case 400:
      return 'VALIDATION_ERROR';
    case 401:
      return 'UNAUTHORIZED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 409:
      return 'CONFLICT';
    case 429:
      return 'RATE_LIMITED';
    default:
      return status >= 500 ? 'INTERNAL' : 'VALIDATION_ERROR';
  }
}
