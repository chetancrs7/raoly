'use client';

import { DEFAULT_PREFERENCES } from '@pm/shared';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { useMigrateLegacyIdleSettings, usePreferences } from '@/lib/preferences';
import { useIdleDetector } from '@/lib/use-idle-detector';

import { IdlePrompt } from './idle-prompt';
import { useCurrentTimer } from './use-timer';

interface IdleState {
  /** The timer the prompt is about (its startedAt). */
  startedAt: string;
  lastActivityAt: Date;
}

/**
 * Asks "Still working?" when a timer (plain or pomodoro) runs with no
 * activity for the threshold set in /settings (saved on the account; the
 * defaults until it loads, as before). Mounted once per signed-in
 * layout. Detection is off while no timer runs, while the prompt is open, and
 * during a pomodoro on /focus (focus mode: reading or thinking isn't idling).
 */
export function IdleDetection() {
  const prefs = usePreferences();
  useMigrateLegacyIdleSettings(prefs.data);
  const settings = prefs.data ?? DEFAULT_PREFERENCES;
  const timer = useCurrentTimer();
  const [idle, setIdle] = useState<IdleState | null>(null);

  const status = timer.data;
  const startedAt = status?.running ? status.startedAt : null;
  const focusing =
    usePathname() === '/focus' && status?.running === true && status.mode === 'pomodoro';

  const onIdle = useCallback(
    (lastActivityAt: Date) => {
      if (!startedAt) return;
      // Idle since before the timer started (started on another device):
      // the timer's start is the last moment that counts.
      const start = new Date(startedAt);
      setIdle({ startedAt, lastActivityAt: lastActivityAt < start ? start : lastActivityAt });
    },
    [startedAt],
  );

  const { reset } = useIdleDetector({
    enabled: settings.idleDetectionEnabled && startedAt !== null && idle === null && !focusing,
    thresholdMinutes: settings.idleDetectionThresholdMinutes,
    onIdle,
  });

  // The timer was stopped (or replaced) elsewhere: nothing left to decide.
  useEffect(() => {
    if (idle && timer.isSuccess && startedAt !== idle.startedAt) setIdle(null);
  }, [idle, timer.isSuccess, startedAt]);

  return (
    <IdlePrompt
      open={idle !== null}
      lastActivityAt={idle?.lastActivityAt ?? new Date(0)}
      onResolve={() => {
        setIdle(null);
        reset();
      }}
    />
  );
}
