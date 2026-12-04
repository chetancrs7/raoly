import { ForbiddenException, HttpException, HttpStatus } from '@nestjs/common';
import type { ApiError } from '@pm/shared';

export const apiError = (code: ApiError['error']['code'], message: string): ApiError => ({
  error: { code, message },
});

/** What Octokit throws (a RequestError), as far as Raoly reads it. */
interface OctokitErrorLike {
  status?: unknown;
  message?: unknown;
  response?: { headers?: Record<string, unknown> };
}

/** GitHub's HTTP status for a failed call, if it got that far. */
export function githubStatus(err: unknown): number | undefined {
  if (typeof err !== 'object' || err === null) return undefined;
  const status = (err as OctokitErrorLike).status;
  return typeof status === 'number' ? status : undefined;
}

/** True when GitHub refused because the token's rate limit is spent. */
export function isRateLimited(err: unknown): boolean {
  const status = githubStatus(err);
  if (status === 429) return true;
  if (status !== 403) return false;
  const headers = (err as OctokitErrorLike).response?.headers ?? {};
  return String(headers['x-ratelimit-remaining']) === '0';
}

/** "GitHub 502: Server Error", short enough for a toast or a log line. */
export function githubErrorMessage(err: unknown): string {
  const status = githubStatus(err);
  const message = err instanceof Error ? err.message : String(err);
  return (status ? `GitHub ${String(status)}: ${message}` : message).slice(0, 300);
}

export const notConnected = () =>
  new ForbiddenException(
    apiError('FORBIDDEN', 'GitHub isn’t connected. Connect it in Settings → Integrations.'),
  );

/**
 * GitHub failures as ours: a refused token → 403 (reconnect), the rate limit
 * → 429, anything else → 502. Never 401: that means the Raoly session ended.
 */
export function toHttp(err: unknown): HttpException {
  if (err instanceof HttpException) return err;
  if (isRateLimited(err)) {
    return new HttpException(
      apiError('RATE_LIMITED', 'GitHub’s rate limit for your token is spent. Try again later.'),
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
  if (githubStatus(err) === 401) {
    return new ForbiddenException(
      apiError(
        'FORBIDDEN',
        'GitHub refused your token (revoked or expired). Reconnect in Settings → Integrations.',
      ),
    );
  }
  return new HttpException(apiError('INTERNAL', githubErrorMessage(err)), HttpStatus.BAD_GATEWAY);
}
