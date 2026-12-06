'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { toast } from 'sonner';

import { useCurrentTimer, useElapsed, useStopRunningTimer } from '@/components/timer/use-timer';
import { askFocusNote } from '@/lib/focus-note';
import {
  breakSecondsRemaining,
  clearPlan,
  endBreak,
  planFor,
  startBreak,
  usePomodoroPhase,
  usePomodoroPlanStore,
  usePomodoroSettings,
} from '@/lib/pomodoro';
import { notify, playChime } from '@/lib/pomodoro-notify';
import { formatDuration } from '@/lib/time-format';

/** A break that ended longer ago than this ends quietly (no chime on return). */
const LATE_BREAK_END_MS = 5 * 60_000;

/**
 * Runs the pomodoro transitions on every signed-in page, not only /focus, so
 * a session ends on time wherever you are. Renders nothing; mounted once per
 * layout, so there is one per tab.
 *  - Focus ends (server elapsed reaches the planned length): stop the timer,
 *    log at most the planned minutes, chime, notify, start the break.
 *  - Break ends: chime, notify, back to idle.
 */
export function PomodoroWatcher() {
  const router = useRouter();
  const pathname = usePathname();
  const timer = useCurrentTimer();
  const elapsed = useElapsed(timer.data, timer.dataUpdatedAt);
  const settings = usePomodoroSettings();
  const plan = usePomodoroPlanStore();
  const phase = usePomodoroPhase();
  const { stop } = useStopRunningTimer();

  const status = timer.data;
  const isPomodoro = status?.running === true && status.mode === 'pomodoro';
  const startedAt = status?.startedAt ?? null;
  const lengths = planFor(startedAt, plan, settings);
  const due = isPomodoro && elapsed >= lengths.workMinutes * 60;

  // Fire once per pomodoro (keyed by its start), however often we re-render.
  const finished = useRef<string | null>(null);
  const awayFromFocus = pathname !== '/focus';

  useEffect(() => {
    if (!due || !startedAt || finished.current === startedAt) return;
    finished.current = startedAt;
    const { workMinutes, breakMinutes } = lengths;
    void (async () => {
      const entry = await stop(startedAt, {
        maxMinutes: workMinutes,
        successToast: () => null,
        // Another tab or device may have stopped it first.
        quietIfGone: true,
      });
      if (!entry) return;
      clearPlan();
      startBreak(breakMinutes);
      // Ended on /focus: ask what got done (the focus screen shows the dialog).
      if (!awayFromFocus) {
        askFocusNote({
          entryId: entry.id,
          description: entry.description,
          durationMinutes: entry.durationMinutes,
        });
      }
      playChime('work-end');
      notify(
        'Pomodoro complete',
        `${formatDuration(entry.durationMinutes)} logged. Take a ${String(breakMinutes)}-minute break.`,
      );
      toast.success('Pomodoro complete — take a break', {
        description: `${formatDuration(entry.durationMinutes)} logged`,
        action: awayFromFocus
          ? {
              label: 'Open focus',
              onClick: () => {
                router.push('/focus');
              },
            }
          : undefined,
      });
    })();
  }, [due, startedAt, lengths, stop, router, awayFromFocus]);

  // The break: one timeout to its end, rescheduled whenever it changes
  // (skipped, extended, or another tab took over).
  useEffect(() => {
    if (phase.phase !== 'break') return;
    const remainingMs = breakSecondsRemaining(phase) * 1000;
    const finish = () => {
      const overdueMs =
        Date.now() - (new Date(phase.startedAt).getTime() + phase.durationMinutes * 60_000);
      endBreak();
      if (overdueMs > LATE_BREAK_END_MS) return;
      playChime('break-end');
      notify('Break over', 'Ready for another pomodoro');
      toast("Break's over — ready for another pomodoro");
    };
    if (remainingMs <= 0) {
      finish();
      return;
    }
    const id = setTimeout(finish, remainingMs);
    return () => {
      clearTimeout(id);
    };
  }, [phase]);

  return null;
}
