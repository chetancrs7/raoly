'use client';

import { useGetTask, useListProjects, useStartTimer } from '@pm/api-client';
import { BellOff, BellRing, Play, Plus, Settings2, SkipForward, Square } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { rememberProject } from '@/components/tasks/last-project';
import {
  useCurrentTimer,
  useElapsed,
  useInvalidateTime,
  useStopRunningTimer,
} from '@/components/timer/use-timer';
import { Button } from '@/components/ui/button';
import { getErrorMessage } from '@/lib/api-error';
import { askFocusNote } from '@/lib/focus-note';
import {
  breakSecondsRemaining,
  clearPlan,
  endBreak,
  extendPlan,
  FOCUS_EXTENDED_MAX,
  planFor,
  startBreak,
  usePomodoroPhase,
  usePomodoroPlanStore,
  usePomodoroSettings,
  writePlan,
} from '@/lib/pomodoro';
import { notificationsSupported, requestNotificationPermission } from '@/lib/pomodoro-notify';
import { formatClock, formatCountdown, formatDuration, pluralMinutes } from '@/lib/time-format';
import { cn } from '@/lib/utils';

import { FocusNoteDialog } from './focus-note-dialog';
import { FocusSoundPanel } from './focus-sound-panel';
import { PomodoroRing, type PomodoroView } from './pomodoro-ring';
import { PomodoroSettingsDialog } from './pomodoro-settings-dialog';
import { PomodoroSetupDialog, type PomodoroStartInput } from './pomodoro-setup-dialog';
import { PomodoroStats } from './pomodoro-stats';

/**
 * docs/design Focus.html, full screen: Focus / Break, the ring and countdown,
 * what the session is for, the controls, then today's stats. The focus phase
 * is the server timer (mode `pomodoro`), so it survives reloads and other
 * pages; the break lives in localStorage. Transitions (and the chime) are run
 * by PomodoroWatcher, so they also happen away from this page.
 *
 * Focus mode for a task: a task's "Focus" opens /focus?taskId=…, which opens
 * the setup with that task and a length to pick. While a session runs: the
 * ambient sound card, "+5 min", and a warning before closing the tab; when it
 * ends here, "What did you do?" for the entry's description.
 */
export function FocusView() {
  const timer = useCurrentTimer();
  const elapsed = useElapsed(timer.data, timer.dataUpdatedAt);
  const settings = usePomodoroSettings();
  const plan = usePomodoroPlanStore();
  const phase = usePomodoroPhase();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const breakLeft = useBreakCountdown();
  const [preset, setPreset] = useState<{ projectId: string; taskId: string } | null>(null);

  const status = timer.data;
  const otherTimer = status?.running === true && status.mode !== 'pomodoro';
  const focusing = status?.running === true && status.mode === 'pomodoro';
  const view: PomodoroView = focusing ? 'focus' : phase.phase === 'break' ? 'break' : 'idle';
  const lengths = planFor(status?.startedAt ?? null, plan, settings);
  const workSeconds = lengths.workMinutes * 60;

  const total =
    view === 'break' && phase.phase === 'break' ? phase.durationMinutes * 60 : workSeconds;
  const remaining =
    view === 'focus' ? Math.max(0, workSeconds - elapsed) : view === 'break' ? breakLeft : total;

  useExitOnEscape(settingsOpen || setupOpen);
  useFocusFromTask(timer.isSuccess && !status?.running, (p) => {
    setPreset(p);
    setSetupOpen(true);
  });

  // Closing the tab mid-session: the browser asks first. (The timer would keep
  // running on the server; the session just wouldn't end here with its note.)
  useEffect(() => {
    if (!focusing) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [focusing]);

  // The countdown in the tab title, so it shows from other tabs.
  useEffect(() => {
    if (view === 'idle') {
      document.title = 'Focus · Raoly';
      return;
    }
    document.title = `${formatCountdown(remaining)} · ${view === 'focus' ? 'Focus' : 'Break'}`;
  }, [view, remaining]);

  const caption =
    view === 'focus'
      ? `Focus · ${String(lengths.workMinutes)} min session`
      : view === 'break'
        ? 'Break · stretch, water'
        : `Ready · ${String(settings.workMinutes)} min focus, ${String(settings.breakMinutes)} min break`;

  return (
    <div className="flex min-h-screen flex-col gap-6 bg-[radial-gradient(ellipse_at_50%_40%,#151515_0%,#0a0a0a_65%)] px-4 py-6 sm:px-10 sm:py-7">
      <header className="flex flex-wrap items-center gap-3">
        <Image
          src="/brand/raoly-mark.png"
          alt="Raoly"
          width={22}
          height={28}
          priority
          className="h-7 w-[22px] object-contain"
        />
        <span className="flex-1" />
        <NotificationChip />
        <Button
          variant="secondary"
          className="h-10 rounded-[14px] bg-surface"
          onClick={() => {
            setSettingsOpen(true);
          }}
        >
          <Settings2 className="size-4" aria-hidden />
          Settings
        </Button>
        <ExitButton />
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="flex flex-1 flex-col items-center justify-center gap-7 outline-none"
      >
        {/* The page has no visible title (docs/design Focus.html); screen
            readers still get one. */}
        <h1 className="sr-only">Focus</h1>
        <PhaseTabs
          view={view}
          disabled={focusing || otherTimer}
          onFocus={() => {
            endBreak();
          }}
          onBreak={() => {
            startBreak(settings.breakMinutes);
          }}
        />

        <PomodoroRing totalSeconds={total} remainingSeconds={remaining} view={view}>
          <span
            role="timer"
            aria-label={view === 'break' ? 'Break time left' : 'Focus time left'}
            className={cn(
              'font-display text-[64px] leading-none font-extralight tracking-[.02em] tabular-nums sm:text-[88px]',
              view === 'idle' && 'text-ink-soft',
            )}
          >
            {timer.isPending ? '--:--' : formatCountdown(remaining)}
          </span>
          <span className="text-sm text-ink-muted">{caption}</span>
        </PomodoroRing>

        {otherTimer ? (
          <OtherTimerNotice startedAt={status.startedAt} elapsed={elapsed} />
        ) : (
          <>
            <SessionLabel
              view={view}
              projectId={focusing ? status.projectId : null}
              taskId={focusing ? status.taskId : null}
              description={focusing ? status.description : null}
            />
            <Controls
              view={view}
              startedAt={status?.startedAt ?? null}
              workMinutes={lengths.workMinutes}
              breakMinutes={lengths.breakMinutes}
              onOpenSetup={() => {
                setSetupOpen(true);
              }}
            />
          </>
        )}
      </main>

      <footer className="flex flex-wrap items-end gap-4">
        <FocusSoundPanel className="flex-[1_1_420px]" />
        <PomodoroStats />
      </footer>

      <PomodoroSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        settings={settings}
      />
      <StartPomodoro
        open={setupOpen}
        onOpenChange={(open) => {
          setSetupOpen(open);
          if (!open) setPreset(null);
        }}
        workMinutes={settings.workMinutes}
        preset={preset}
        onStarted={() => {
          setSetupOpen(false);
          setPreset(null);
        }}
      />
      <FocusNoteDialog />
    </div>
  );
}

/** Seconds left in the current break, ticking every second. */
function useBreakCountdown(): number {
  const phase = usePomodoroPhase();
  const [left, setLeft] = useState(() => breakSecondsRemaining(phase));
  useEffect(() => {
    setLeft(breakSecondsRemaining(phase));
    if (phase.phase !== 'break') return;
    const id = setInterval(() => {
      setLeft(breakSecondsRemaining(phase));
    }, 1000);
    return () => {
      clearInterval(id);
    };
  }, [phase]);
  return left;
}

/**
 * /focus?taskId=… (a task's "Focus"): once the timer is known to be idle,
 * open the setup for that task, then drop the parameter so a reload doesn't
 * ask again. With a session already running, it's simply shown.
 */
function useFocusFromTask(
  idle: boolean,
  open: (preset: { projectId: string; taskId: string }) => void,
) {
  const router = useRouter();
  const taskId = useSearchParams().get('taskId');
  const task = useGetTask(taskId ?? '', { query: { enabled: taskId !== null } });
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!taskId || handled.current === taskId) return;
    if (task.isError) {
      handled.current = taskId;
      router.replace('/focus');
      return;
    }
    if (!task.data) return;
    handled.current = taskId;
    router.replace('/focus');
    if (idle) open({ projectId: task.data.projectId, taskId: task.data.id });
  }, [taskId, task.data, task.isError, idle, open, router]);
}

/** Back where you came from (or /time when opened directly). */
function useExit() {
  const router = useRouter();
  return useCallback(() => {
    const cameFromApp =
      window.history.length > 1 && document.referrer.startsWith(window.location.origin);
    if (cameFromApp) router.back();
    else router.push('/time');
  }, [router]);
}

/** Esc leaves focus mode, unless a dialog is open (Esc closes that first). */
function useExitOnEscape(dialogOpen: boolean) {
  const exit = useExit();
  useEffect(() => {
    if (dialogOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      exit();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [dialogOpen, exit]);
}

function ExitButton() {
  const exit = useExit();
  return (
    <Button variant="secondary" className="h-10 rounded-[14px] bg-surface" onClick={exit}>
      Exit focus
      <kbd className="font-sans text-[11px] text-ink-faint">Esc</kbd>
    </Button>
  );
}

/**
 * Where the design shows "Do not disturb", the notification state: system
 * notifications only appear when this tab is hidden at a transition.
 */
function NotificationChip() {
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported' | null>(null);
  useEffect(() => {
    setPermission(notificationsSupported() ? Notification.permission : 'unsupported');
  }, []);

  if (permission === null || permission === 'unsupported') return null;
  const chip = 'inline-flex h-8 items-center gap-2 rounded-full bg-sky-tint px-3 text-xs text-sky';
  if (permission === 'granted') {
    return (
      <span className={chip}>
        <BellRing className="size-3.5" aria-hidden />
        Notifications on · when this tab is hidden
      </span>
    );
  }
  if (permission === 'denied') {
    return (
      <span className={cn(chip, 'bg-raised text-ink-muted')}>
        <BellOff className="size-3.5" aria-hidden />
        Notifications blocked · chime only
      </span>
    );
  }
  return (
    <button
      type="button"
      className={cn(
        chip,
        'outline-none hover:bg-sky-tint/70 focus-visible:ring-2 focus-visible:ring-ring',
      )}
      onClick={() => {
        void requestNotificationPermission().then((p) => {
          if (p) setPermission(p);
        });
      }}
    >
      <BellRing className="size-3.5" aria-hidden />
      Turn on notifications
    </button>
  );
}

function PhaseTabs({
  view,
  disabled,
  onFocus,
  onBreak,
}: {
  view: PomodoroView;
  disabled: boolean;
  onFocus: () => void;
  onBreak: () => void;
}) {
  const pill = (on: boolean) =>
    cn(
      'h-10 rounded-full px-4 text-[13px] font-medium transition-colors duration-160 ease-raoly outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default',
      on ? 'bg-ink text-canvas' : 'text-ink-muted enabled:hover:text-ink',
    );
  return (
    <div
      role="group"
      aria-label="Phase"
      className="flex gap-1 rounded-full border border-divider bg-[#141414] p-1"
    >
      <button
        type="button"
        aria-pressed={view !== 'break'}
        disabled={disabled}
        title={view === 'break' ? 'End the break' : undefined}
        onClick={onFocus}
        className={pill(view !== 'break')}
      >
        Focus
      </button>
      <button
        type="button"
        aria-pressed={view === 'break'}
        disabled={disabled || view === 'break'}
        title={view === 'idle' ? 'Take a break now' : undefined}
        onClick={onBreak}
        className={pill(view === 'break')}
      >
        Break
      </button>
    </div>
  );
}

/** What the session is for: the task (or note, or project), then the project. */
function SessionLabel({
  view,
  projectId,
  taskId,
  description,
}: {
  view: PomodoroView;
  projectId: string | null;
  taskId: string | null;
  description: string | null;
}) {
  const projects = useListProjects({ pageSize: 100 }, { query: { enabled: projectId !== null } });
  const task = useGetTask(taskId ?? '', { query: { enabled: taskId !== null } });
  const project = projects.data?.items.find((p) => p.id === projectId);

  if (view !== 'focus') {
    return (
      <div className="text-center">
        <div className="font-display text-[22px]">
          {view === 'break' ? 'Step away from the screen' : 'One thing at a time'}
        </div>
        <div className="mt-1 text-[13px] text-ink-muted">
          Every finished session is logged to time entries automatically
        </div>
      </div>
    );
  }
  // Without a task or note the project is the title; don't repeat it below.
  const named = task.data?.title ?? description;
  return (
    <div className="max-w-xl text-center">
      <div className="line-clamp-2 font-display text-[22px]">{named ?? project?.name ?? '…'}</div>
      <div className="mt-1 text-[13px] text-ink-muted">
        {named ? `${project?.name ?? '…'} · ` : ''}logging to time entries automatically
      </div>
    </div>
  );
}

const btn = 'h-12 rounded-[14px] px-5';

function Controls({
  view,
  startedAt,
  workMinutes,
  breakMinutes,
  onOpenSetup,
}: {
  view: PomodoroView;
  startedAt: string | null;
  workMinutes: number;
  breakMinutes: number;
  onOpenSetup: () => void;
}) {
  const { stop, pending } = useStopRunningTimer();
  const phase = usePomodoroPhase();

  if (view === 'focus') {
    const finish = async (thenBreak: boolean) => {
      const entry = await stop(startedAt, {
        maxMinutes: workMinutes,
        successToast: (e) =>
          thenBreak
            ? `Pomodoro logged · ${formatDuration(e.durationMinutes)} — take a break`
            : `Pomodoro logged · ${formatDuration(e.durationMinutes)}`,
      });
      if (!entry) return;
      clearPlan();
      if (thenBreak) startBreak(breakMinutes);
      askFocusNote({
        entryId: entry.id,
        description: entry.description,
        durationMinutes: entry.durationMinutes,
      });
    };
    const canExtend = startedAt !== null && workMinutes + 5 <= FOCUS_EXTENDED_MAX;
    return (
      <div className="flex flex-wrap justify-center gap-3">
        <Button
          variant="secondary"
          className={cn(btn, 'bg-surface')}
          disabled={pending}
          onClick={() => void finish(true)}
        >
          <SkipForward className="size-4" aria-hidden />
          Skip to break
        </Button>
        <Button
          className={cn(btn, 'min-w-40')}
          disabled={pending}
          onClick={() => void finish(false)}
        >
          <Square className="size-3.5 fill-current" aria-hidden />
          {pending ? 'Stopping…' : 'Stop early'}
        </Button>
        <Button
          variant="secondary"
          className={cn(btn, 'bg-surface')}
          disabled={pending || !canExtend}
          onClick={() => {
            if (startedAt && extendPlan(startedAt, { workMinutes, breakMinutes })) {
              toast.success(`5 more minutes · ${pluralMinutes(workMinutes + 5)} in all`);
            }
          }}
        >
          <Plus className="size-4" aria-hidden />5 min
        </Button>
      </div>
    );
  }

  if (view === 'break' && phase.phase === 'break') {
    return (
      <div className="flex flex-wrap justify-center gap-3">
        <Button className={cn(btn, 'min-w-40')} onClick={endBreak}>
          <SkipForward className="size-4" aria-hidden />
          Skip break
        </Button>
        <Button
          variant="secondary"
          className={cn(btn, 'bg-surface')}
          disabled={phase.durationMinutes + 5 > 60}
          onClick={() => {
            startBreak(phase.durationMinutes + 5, new Date(phase.startedAt));
          }}
        >
          +5 min
        </Button>
      </div>
    );
  }

  return (
    <Button className={cn(btn, 'min-w-40')} onClick={onOpenSetup}>
      <Play className="size-4 fill-current" aria-hidden />
      Start {workMinutes}-minute focus
    </Button>
  );
}

/** A plain timer is running: one timer at a time, so it has to stop first. */
function OtherTimerNotice({ startedAt, elapsed }: { startedAt: string | null; elapsed: number }) {
  const { stop, pending } = useStopRunningTimer();
  return (
    <div className="flex max-w-md flex-col items-center gap-4 text-center">
      <p className="text-sm text-ink-muted">
        A timer is already running ({formatClock(elapsed)}). One timer runs at a time — stop it to
        start a pomodoro.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button variant="secondary" className={cn(btn, 'bg-surface')} asChild>
          <Link href="/time">Open time tracking</Link>
        </Button>
        <Button
          variant="destructive"
          className={btn}
          disabled={pending}
          onClick={() => void stop(startedAt)}
        >
          <Square className="size-3.5 fill-current" aria-hidden />
          {pending ? 'Stopping…' : 'Stop timer'}
        </Button>
      </div>
    </div>
  );
}

/** The setup dialog plus the start call: mode `pomodoro` on the shared timer. */
function StartPomodoro({
  open,
  onOpenChange,
  workMinutes,
  preset,
  onStarted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workMinutes: number;
  preset: { projectId: string; taskId: string } | null;
  onStarted: () => void;
}) {
  const start = useStartTimer();
  const invalidate = useInvalidateTime();
  const settings = usePomodoroSettings();

  async function onStart({ workMinutes: length, ...input }: PomodoroStartInput) {
    // Ask while the click still counts as a user gesture.
    void requestNotificationPermission();
    try {
      const { status, alreadyRunning } = await start.mutateAsync({
        data: { ...input, mode: 'pomodoro' },
      });
      if (alreadyRunning) {
        toast.info(
          status.mode === 'pomodoro'
            ? 'A pomodoro was already running — showing that one'
            : 'A timer is already running — stop it first',
        );
      } else if (status.startedAt) {
        endBreak();
        writePlan(status.startedAt, { workMinutes: length, breakMinutes: settings.breakMinutes });
        rememberProject(input.projectId);
        toast.success(`Focus for ${pluralMinutes(length)}`);
      }
      onStarted();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      await invalidate();
    }
  }

  return (
    <PomodoroSetupDialog
      open={open}
      onOpenChange={onOpenChange}
      workMinutes={workMinutes}
      preset={preset}
      pending={start.isPending}
      onStart={(input) => void onStart(input)}
    />
  );
}
