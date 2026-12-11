type Priority = 'polite' | 'assertive';
type Listener = (message: string, priority: Priority) => void;

let listener: Listener | null = null;

/**
 * Called by <LiveRegion> on mount. Returns an unregister for its unmount,
 * which leaves a newer registration alone.
 */
export function registerAnnouncer(fn: Listener): () => void {
  listener = fn;
  return () => {
    if (listener === fn) listener = null;
  };
}

/**
 * Reads a message to screen readers. Callable from anywhere: components,
 * TanStack Query callbacks, the offline sync and other non-React code. A
 * no-op when no <LiveRegion> is mounted.
 *
 * Toasts are announced already (Sonner's list is a polite live region), so
 * don't announce what a toast says: that reads it twice. Use this for
 * changes nothing else speaks, and 'assertive' only for failures that need
 * attention now.
 */
export function announce(message: string, priority: Priority = 'polite'): void {
  listener?.(message, priority);
}
