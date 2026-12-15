/**
 * `work`, or a rejection after `ms` if it hasn't settled. For calls that can
 * wait forever: ioredis and BullMQ queue commands while Redis is down. The
 * timer doesn't keep the process alive.
 */
export function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timeout after ${String(ms)}ms`));
    }, ms);
    timer.unref();
  });
  return Promise.race([work, timeout]).finally(() => {
    clearTimeout(timer);
  });
}
