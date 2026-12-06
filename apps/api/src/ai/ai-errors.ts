import { APICallError, RetryError } from 'ai';

/** The last attempt's error: the SDK wraps retried failures in a RetryError. */
function unwrap(err: unknown): unknown {
  return RetryError.isInstance(err) ? err.lastError : err;
}

/**
 * The HTTP status the AI provider (Gemini or an OpenAI-compatible server)
 * answered with, if the error came from it. Looks through RetryError and
 * `cause`.
 */
export function aiErrorStatus(err: unknown): number | undefined {
  let e: unknown = err;
  for (let depth = 0; e && depth < 4; depth++) {
    e = unwrap(e);
    if (APICallError.isInstance(e) && e.statusCode !== undefined) return e.statusCode;
    e = (e as { cause?: unknown }).cause;
  }
  return undefined;
}

/** The server never answered (not running, wrong URL, refused connection). */
export function isUnreachable(err: unknown): boolean {
  let e: unknown = err;
  for (let depth = 0; e && depth < 5; depth++) {
    e = unwrap(e);
    if (APICallError.isInstance(e)) {
      if (e.statusCode !== undefined) return false;
      // The SDK's wording for a request that got no response at all.
      if (e.message.startsWith('Cannot connect to API')) return true;
    }
    const code = (e as { code?: unknown }).code;
    if (
      typeof code === 'string' &&
      /^(ECONNREFUSED|ENOTFOUND|EAI_AGAIN|ECONNRESET|UND_ERR_CONNECT_TIMEOUT)$/.test(code)
    ) {
      return true;
    }
    if (e instanceof TypeError && e.message === 'fetch failed') return true;
    e = (e as { cause?: unknown }).cause;
  }
  return false;
}

/** For logs: status and message, trimmed. */
export function describeAiError(err: unknown): string {
  const status = aiErrorStatus(err);
  const message = err instanceof Error ? err.message : String(err);
  return `${status ? `${String(status)} ` : ''}${message}`.slice(0, 300);
}
