'use client';

import { useGetTask, useListProjects, useStartTimer } from '@pm/api-client';
import type { TimerStatus } from '@pm/shared';
import { format, parseISO } from 'date-fns';
import { Play, Square } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useState } from 'react';
import { toast } from 'sonner';

import { ProjectDot } from '@/components/projects/project-dot';
import { rememberedProject, rememberProject } from '@/components/tasks/last-project';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/api-error';
import { formatClock } from '@/lib/time-format';
import { cn } from '@/lib/utils';

import { TaskSelect } from './task-select';
import { readDraft, writeDraft } from './timer-draft';
import { useCurrentTimer, useElapsed, useInvalidateTime, useStopRunningTimer } from './use-timer';

/**
 * The big timer card from Time.html. Idle: 00:00:00, the project, work
 * description, billable flag and optional task, then "Start timer". Running:
 * "Running since …", the live clock, "Stop timer", and the same fields; the
 * project and task are fixed once started, the description and billable flag
 * are applied to the entry when it's saved.
 */
export function TimerCard() {
  const timer = useCurrentTimer();
  const elapsed = useElapsed(timer.data, timer.dataUpdatedAt);

  if (timer.isPending) {
    return <Skeleton className="h-[260px] rounded-card" />;
  }
  if (timer.isError) {
    return (
      <section className="flex flex-col items-center gap-3 rounded-card border border-coral/30 bg-coral-tint/40 p-10 text-center">
        <p className="text-sm text-ink-muted">
          Couldn’t reach the timer. {getErrorMessage(timer.error)}
        </p>
        <button
          type="button"
          className="text-sm underline underline-offset-2"
          onClick={() => {
            void timer.refetch();
          }}
        >
          Try again
        </button>
      </section>
    );
  }
  return timer.data.running ? <RunningCard status={timer.data} elapsed={elapsed} /> : <IdleCard />;
}

function IdleCard() {
  const ids = { project: useId(), description: useId(), billable: useId(), task: useId() };
  const projects = useListProjects({ pageSize: 100 });
  const start = useStartTimer();
  const invalidate = useInvalidateTime();
  const [projectId, setProjectId] = useState('');
  const [taskId, setTaskId] = useState('');
  const [description, setDescription] = useState('');
  const [isBillable, setIsBillable] = useState(true);

  // Start from the last project used, if it still exists.
  const items = projects.data?.items ?? [];
  useEffect(() => {
    if (projectId || items.length === 0) return;
    const remembered = rememberedProject();
    setProjectId(
      items.some((p) => p.id === remembered) ? (remembered ?? '') : (items[0]?.id ?? ''),
    );
  }, [items, projectId]);

  async function onStart() {
    if (!projectId) {
      toast.error('Pick a project first');
      return;
    }
    try {
      const { status, alreadyRunning } = await start.mutateAsync({
        data: {
          projectId,
          taskId: taskId || undefined,
          description: description.trim() || undefined,
        },
      });
      if (alreadyRunning) {
        toast.info('A timer was already running — showing that one');
      } else if (status.startedAt) {
        writeDraft({ startedAt: status.startedAt, description: description.trim(), isBillable });
        rememberProject(projectId);
        setDescription('');
        setTaskId('');
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      await invalidate();
    }
  }

  return (
    <section className="flex flex-col items-center gap-6 rounded-card border border-border bg-surface px-6 py-10 text-center">
      <span
        aria-hidden
        className="font-display text-[56px] leading-none font-extralight tracking-[.02em] text-[#6A6964] tabular-nums sm:text-[72px]"
      >
        00:00:00
      </span>

      <div className="grid w-full max-w-3xl gap-4 text-left sm:grid-cols-[1fr_2fr]">
        <label htmlFor={ids.project} className="flex flex-col gap-2 text-[13px] text-ink-muted">
          <span>
            <b className="font-medium text-ink">1.</b> Select project
          </span>
          <NativeSelect
            id={ids.project}
            value={projectId}
            onChange={(e) => {
              setProjectId(e.target.value);
              setTaskId('');
            }}
            disabled={projects.isPending}
          >
            {items.length === 0 && (
              <option value="">{projects.isPending ? 'Loading…' : 'No projects yet'}</option>
            )}
            {items.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label htmlFor={ids.description} className="flex flex-col gap-2 text-[13px] text-ink-muted">
          <span>
            <b className="font-medium text-ink">2.</b> Describe the work
          </span>
          <textarea
            id={ids.description}
            rows={1}
            maxLength={2000}
            value={description}
            placeholder="What are you working on?"
            onChange={(e) => {
              setDescription(e.target.value);
            }}
            className="min-h-11 resize-none rounded-[12px] border border-input bg-canvas px-3 py-2.5 text-sm text-ink outline-none placeholder:text-ink-faint focus-visible:border-ring"
          />
        </label>
      </div>

      <div className="flex w-full max-w-3xl flex-wrap items-center justify-center gap-5 text-[13px]">
        <BillableToggle id={ids.billable} checked={isBillable} onChange={setIsBillable} />
        <label htmlFor={ids.task} className="flex items-center gap-2 text-ink-muted">
          Task (optional)
          <TaskSelect id={ids.task} projectId={projectId} value={taskId} onChange={setTaskId} />
        </label>
      </div>

      <button
        type="button"
        onClick={() => void onStart()}
        disabled={start.isPending || !projectId}
        className="inline-flex h-[72px] items-center gap-3.5 rounded-full bg-ink px-11 font-display text-xl font-semibold text-canvas transition-colors duration-160 ease-raoly hover:bg-ink/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none disabled:opacity-60"
      >
        <Play className="size-[22px] fill-current" aria-hidden />
        {start.isPending ? 'Starting…' : 'Start timer'}
      </button>
      <p className="text-[13px] text-ink-muted">
        One active timer at a time · saved as an entry when you stop.
      </p>
    </section>
  );
}

function RunningCard({ status, elapsed }: { status: TimerStatus; elapsed: number }) {
  const ids = { description: useId(), billable: useId() };
  const startedAt = status.startedAt ?? '';
  const projects = useListProjects({ pageSize: 100 });
  const project = projects.data?.items.find((p) => p.id === status.projectId);
  const { stop, pending } = useStopRunningTimer();

  // Edits made while running, saved per timer so any Stop button applies them.
  const [draft, setDraft] = useState(
    () =>
      readDraft(startedAt) ?? {
        startedAt,
        description: status.description ?? '',
        isBillable: true,
      },
  );
  const change = (patch: Partial<typeof draft>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    writeDraft(next);
  };

  return (
    <section className="flex flex-col gap-6 rounded-card border border-border bg-surface p-7">
      <div className="flex flex-wrap items-center gap-5">
        <span className="inline-flex items-center gap-2 text-[13px] text-mint">
          <span aria-hidden className="size-2.5 animate-pulse rounded-full bg-mint" />
          {status.mode === 'pomodoro' ? 'Pomodoro since' : 'Running since'}{' '}
          {startedAt ? format(parseISO(startedAt), 'HH:mm') : '…'}
          {status.mode === 'pomodoro' && (
            <Link
              href="/focus"
              className="text-ink-muted underline underline-offset-2 hover:text-ink"
            >
              Open focus
            </Link>
          )}
        </span>
        <span
          role="timer"
          aria-label="Elapsed time"
          className="min-w-0 flex-[1_1_200px] font-display text-[56px] leading-none font-extralight tracking-[.02em] tabular-nums sm:text-[72px]"
        >
          {formatClock(elapsed)}
        </span>
        <button
          type="button"
          onClick={() => void stop(startedAt || null)}
          disabled={pending}
          className="inline-flex h-16 items-center gap-3 rounded-full bg-coral px-9 font-display text-lg font-semibold text-canvas transition-colors duration-160 ease-raoly hover:bg-coral/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none disabled:opacity-60"
        >
          <Square className="size-[18px] fill-current" aria-hidden />
          {pending ? 'Stopping…' : 'Stop timer'}
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
        <div className="flex flex-col gap-2 text-[13px] text-ink-muted">
          <span>
            <b className="font-medium text-ink">1.</b> Project
          </span>
          <div className="flex h-11 items-center gap-2.5 rounded-[12px] border border-border bg-canvas px-3 text-sm text-ink">
            <ProjectDot color={project?.color ?? null} />
            <span className="truncate">{project?.name ?? '…'}</span>
          </div>
        </div>
        <label htmlFor={ids.description} className="flex flex-col gap-2 text-[13px] text-ink-muted">
          <span>
            <b className="font-medium text-ink">2.</b> Describe the work
          </span>
          <textarea
            id={ids.description}
            rows={2}
            maxLength={2000}
            value={draft.description}
            placeholder="What are you working on?"
            onChange={(e) => {
              change({ description: e.target.value });
            }}
            className="resize-none rounded-[12px] border border-input bg-canvas px-3 py-2.5 text-sm text-ink outline-none placeholder:text-ink-faint focus-visible:border-ring"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-5 text-[13px]">
        <BillableToggle
          id={ids.billable}
          checked={draft.isBillable}
          onChange={(isBillable) => {
            change({ isBillable });
          }}
        />
        {status.taskId && <RunningTask taskId={status.taskId} />}
        <span className="text-xs text-ink-muted">
          One active timer at a time · saved when you stop
        </span>
      </div>
    </section>
  );
}

function BillableToggle({
  id,
  checked,
  onChange,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-center gap-2 text-ink">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => {
          onChange(e.target.checked);
        }}
        className={cn('size-[18px] cursor-pointer accent-mint')}
      />
      Billable
    </label>
  );
}

function RunningTask({ taskId }: { taskId: string }) {
  const task = useGetTask(taskId);
  return (
    <span className="flex min-w-0 items-center gap-2 text-ink-muted">
      Task
      <span className="truncate text-ink">{task.data?.title ?? '…'}</span>
    </span>
  );
}
