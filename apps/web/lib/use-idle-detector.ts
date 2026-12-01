'use client';

import { useCallback, useEffect, useRef } from 'react';

const CHANNEL = 'raoly:idle-activity';
/** Tell other tabs about activity at most this often. */
const BROADCAST_EVERY_MS = 10_000;
/** How often a visible tab checks for idleness. */
const CHECK_EVERY_MS = 30_000;

const ACTIVITY_EVENTS = [
  'mousemove',
  'mousedown',
  'keydown',
  'scroll',
  'wheel',
  'touchstart',
  'touchmove',
] as const;

interface ActivityMessage {
  type: 'activity';
  at: number;
}

/**
 * Calls `onIdle(lastActivityAt)` once when there has been no input in any tab
 * of the app for `thresholdMinutes`. Call `reset()` once the user has
 * answered, to count again from now.
 *
 * - Activity is kept in a ref: mousemove fires constantly, and nothing needs
 *   to re-render for it.
 * - Tabs share activity over a BroadcastChannel, throttled to one message per
 *   10s, so working in one tab keeps the others from prompting.
 * - Checks run every 30s, and immediately when the tab becomes visible again:
 *   hidden tabs' timers are throttled or frozen, so returning after the
 *   laptop slept still prompts at once.
 * - Turning detection on (a timer starts) counts as activity, so time spent
 *   with detection off doesn't count as idle.
 */
export function useIdleDetector({
  enabled,
  thresholdMinutes,
  onIdle,
}: {
  enabled: boolean;
  thresholdMinutes: number;
  onIdle: (lastActivityAt: Date) => void;
}): { reset: () => void } {
  const lastActivity = useRef(0);
  const prompted = useRef(false);
  const onIdleRef = useRef(onIdle);
  useEffect(() => {
    onIdleRef.current = onIdle;
  }, [onIdle]);

  const thresholdMs = Math.max(1, thresholdMinutes) * 60_000;

  useEffect(() => {
    if (!enabled) return;
    lastActivity.current = Date.now();
    prompted.current = false;

    const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);
    let lastBroadcast = 0;

    const onActivity = () => {
      const now = Date.now();
      lastActivity.current = now;
      if (channel && now - lastBroadcast > BROADCAST_EVERY_MS) {
        lastBroadcast = now;
        try {
          channel.postMessage({ type: 'activity', at: now } satisfies ActivityMessage);
        } catch {
          // Channel closed while unmounting.
        }
      }
    };
    if (channel) {
      channel.onmessage = (e: MessageEvent<Partial<ActivityMessage> | null>) => {
        const at = e.data?.type === 'activity' ? e.data.at : undefined;
        if (typeof at === 'number') lastActivity.current = Math.max(lastActivity.current, at);
      };
    }

    const check = () => {
      if (prompted.current) return;
      if (Date.now() - lastActivity.current >= thresholdMs) {
        prompted.current = true;
        onIdleRef.current(new Date(lastActivity.current));
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') check();
    };

    for (const e of ACTIVITY_EVENTS) window.addEventListener(e, onActivity, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    const interval = setInterval(check, CHECK_EVERY_MS);

    return () => {
      for (const e of ACTIVITY_EVENTS) window.removeEventListener(e, onActivity);
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(interval);
      channel?.close();
    };
  }, [enabled, thresholdMs]);

  const reset = useCallback(() => {
    lastActivity.current = Date.now();
    prompted.current = false;
  }, []);

  return { reset };
}
