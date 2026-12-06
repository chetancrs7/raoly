'use client';

import { useListProjects } from '@pm/api-client';
import { useEffect, useId, useState } from 'react';

import { rememberedProject } from '@/components/tasks/last-project';
import { TaskSelect } from '@/components/timer/task-select';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { FOCUS_LENGTH_MAX, FOCUS_LENGTH_MIN, FOCUS_PRESETS } from '@/lib/pomodoro';
import { pluralMinutes } from '@/lib/time-format';
import { cn } from '@/lib/utils';

export interface PomodoroStartInput {
  projectId: string;
  taskId?: string;
  description?: string;
  /** This session's length; the break keeps your setting. */
  workMinutes: number;
}

/**
 * What the pomodoro is for and how long: a project (the last one used by
 * default), an optional task, a short note, and the length (15 / 25 / 45 /
 * 90 or 5–180 custom; your setting by default). Opened from a task's
 * "Focus", the project and task come filled in.
 */
export function PomodoroSetupDialog({
  open,
  onOpenChange,
  workMinutes,
  pending,
  onStart,
  preset,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The default length (your pomodoro setting). */
  workMinutes: number;
  pending: boolean;
  onStart: (input: PomodoroStartInput) => void;
  /** Start from a task: its project and the task itself. */
  preset?: { projectId: string; taskId: string } | null;
}) {
  const ids = { custom: useId() };
  const projects = useListProjects({ pageSize: 100 }, { query: { enabled: open } });
  const [projectId, setProjectId] = useState('');
  const [taskId, setTaskId] = useState('');
  const [description, setDescription] = useState('');
  const [length, setLength] = useState<number | 'custom'>(workMinutes);
  const [custom, setCustom] = useState('');
  const [tried, setTried] = useState(false);

  const items = projects.data?.items;
  useEffect(() => {
    if (!open) return;
    setTaskId(preset?.taskId ?? '');
    if (preset) setProjectId(preset.projectId);
    setDescription('');
    const isPreset = (FOCUS_PRESETS as readonly number[]).includes(workMinutes);
    setLength(isPreset ? workMinutes : 'custom');
    setCustom(isPreset ? '' : String(workMinutes));
    setTried(false);
  }, [open, preset, workMinutes]);
  // The last project used, if it still exists; else the first one. Not when
  // starting from a task: its project is set above.
  useEffect(() => {
    if (!open || !items || preset || items.some((p) => p.id === projectId)) return;
    const remembered = rememberedProject();
    setProjectId((items.find((p) => p.id === remembered) ?? items.at(0))?.id ?? '');
  }, [open, items, projectId, preset]);

  const customMinutes = Number(custom);
  const customOk =
    Number.isInteger(customMinutes) &&
    customMinutes >= FOCUS_LENGTH_MIN &&
    customMinutes <= FOCUS_LENGTH_MAX;
  const minutes = length === 'custom' ? (customOk ? customMinutes : null) : length;
  const missingProject = tried && !projectId;
  const badLength = tried && minutes === null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{preset ? 'Focus on this task' : 'Start a pomodoro'}</DialogTitle>
          <DialogDescription>
            {minutes ? pluralMinutes(minutes) : 'A session'} of focus, logged to time entries when
            it ends.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setTried(true);
            if (!projectId || minutes === null) return;
            onStart({
              projectId,
              taskId: taskId || undefined,
              description: description.trim() || undefined,
              workMinutes: minutes,
            });
          }}
          className="flex flex-col gap-5"
        >
          <Field data-invalid={badLength}>
            <FieldLabel>Length</FieldLabel>
            <div role="radiogroup" aria-label="Length" className="grid grid-cols-5 gap-2">
              {FOCUS_PRESETS.map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={length === m}
                  onClick={() => {
                    setLength(m);
                  }}
                  className={cn(
                    'flex h-14 flex-col items-center justify-center rounded-[14px] border text-sm transition-colors duration-160',
                    length === m
                      ? 'border-ink bg-ink text-canvas'
                      : 'border-border-strong bg-transparent text-ink hover:bg-raised',
                  )}
                >
                  <span className="text-base font-medium tabular-nums">{m}</span>
                  <span
                    className={cn(
                      'text-[11px]',
                      length === m ? 'text-canvas/70' : 'text-ink-faint',
                    )}
                  >
                    min
                  </span>
                </button>
              ))}
              <button
                type="button"
                role="radio"
                aria-checked={length === 'custom'}
                onClick={() => {
                  setLength('custom');
                }}
                className={cn(
                  'flex h-14 items-center justify-center rounded-[14px] border text-sm transition-colors duration-160',
                  length === 'custom'
                    ? 'border-ink bg-ink text-canvas'
                    : 'border-border-strong bg-transparent text-ink hover:bg-raised',
                )}
              >
                Other
              </button>
            </div>
            {length === 'custom' && (
              <div className="flex items-center gap-2">
                <label htmlFor={ids.custom} className="sr-only">
                  Minutes
                </label>
                <Input
                  id={ids.custom}
                  inputMode="numeric"
                  autoFocus
                  value={custom}
                  aria-invalid={badLength}
                  placeholder="e.g. 30"
                  onChange={(e) => {
                    setCustom(e.target.value);
                  }}
                  className="w-28"
                />
                <span className="text-sm text-ink-muted">minutes</span>
              </div>
            )}
            {badLength ? (
              <FieldError>{`Whole minutes, ${String(FOCUS_LENGTH_MIN)} to ${String(FOCUS_LENGTH_MAX)}`}</FieldError>
            ) : (
              <FieldDescription>The break after it keeps your setting.</FieldDescription>
            )}
          </Field>
          <Field data-invalid={missingProject}>
            <FieldLabel htmlFor="pomodoro-project">Project</FieldLabel>
            <NativeSelect
              id="pomodoro-project"
              value={projectId}
              aria-invalid={missingProject}
              onChange={(e) => {
                setProjectId(e.target.value);
                setTaskId('');
              }}
            >
              <option value="" disabled>
                {projects.isPending ? 'Loading…' : 'Pick a project'}
              </option>
              {items?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </NativeSelect>
            <FieldError>{missingProject ? 'Pick a project' : undefined}</FieldError>
          </Field>
          <Field>
            <FieldLabel htmlFor="pomodoro-task">
              Task <span className="font-normal text-ink-faint">(optional)</span>
            </FieldLabel>
            <TaskSelect
              id="pomodoro-task"
              projectId={projectId}
              value={taskId}
              onChange={setTaskId}
              className="min-w-0"
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="pomodoro-description">
              Focus on <span className="font-normal text-ink-faint">(optional)</span>
            </FieldLabel>
            <Input
              id="pomodoro-description"
              placeholder="Describe the work"
              maxLength={2000}
              autoComplete="off"
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
              }}
            />
          </Field>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                onOpenChange(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? 'Starting…' : `Start ${minutes ? `${String(minutes)}-minute` : ''} focus`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
