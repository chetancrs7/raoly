'use client';

import { useListProjects } from '@pm/api-client';
import { useEffect, useState } from 'react';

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
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { pluralMinutes } from '@/lib/time-format';

export interface PomodoroStartInput {
  projectId: string;
  taskId?: string;
  description?: string;
}

/**
 * What the pomodoro is for: a project (the last one used by default), an
 * optional task and a short note. The session is logged against them.
 */
export function PomodoroSetupDialog({
  open,
  onOpenChange,
  workMinutes,
  pending,
  onStart,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workMinutes: number;
  pending: boolean;
  onStart: (input: PomodoroStartInput) => void;
}) {
  const projects = useListProjects({ pageSize: 100 }, { query: { enabled: open } });
  const [projectId, setProjectId] = useState('');
  const [taskId, setTaskId] = useState('');
  const [description, setDescription] = useState('');
  const [tried, setTried] = useState(false);

  const items = projects.data?.items;
  useEffect(() => {
    if (!open) return;
    setTaskId('');
    setDescription('');
    setTried(false);
  }, [open]);
  // The last project used, if it still exists; else the first one.
  useEffect(() => {
    if (!open || !items || items.some((p) => p.id === projectId)) return;
    const remembered = rememberedProject();
    setProjectId((items.find((p) => p.id === remembered) ?? items.at(0))?.id ?? '');
  }, [open, items, projectId]);

  const missingProject = tried && !projectId;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Start a pomodoro</DialogTitle>
          <DialogDescription>
            {pluralMinutes(workMinutes)} of focus, logged to time entries when it ends.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setTried(true);
            if (!projectId) return;
            onStart({
              projectId,
              taskId: taskId || undefined,
              description: description.trim() || undefined,
            });
          }}
          className="flex flex-col gap-5"
        >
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
              {pending ? 'Starting…' : `Start ${String(workMinutes)}-minute focus`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
