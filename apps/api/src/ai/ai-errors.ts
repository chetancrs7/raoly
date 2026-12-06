import { APICallError, RetryError } from 'ai';

/**
 * The HTTP status Gemini answered with, if the error came from it. After its
 * retries the SDK throws a RetryError holding the last attempt's error, so
 * that (and any `cause`) is looked through.
 */
export function geminiStatus(err: unknown): number | undefined {
  let e: unknown = err;
  for (let depth = 0; e && depth < 4; depth++) {
    if (APICallError.isInstance(e)) return e.statusCode;
    e = RetryError.isInstance(e) ? e.lastError : (e as { cause?: unknown }).cause;
  }
  return undefined;
}

/** For logs: status and message, trimmed. */
export function describeAiError(err: unknown): string {
  const status = geminiStatus(err);
  const message = err instanceof Error ? err.message : String(err);
  return `${status ? `${String(status)} ` : ''}${message}`.slice(0, 300);
}
