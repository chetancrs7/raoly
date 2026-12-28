'use client';

import { useCreateTask, useListProjects } from '@pm/api-client';
import { type ParsedTask, TASK_PRIORITIES, type TaskPriority } from '@pm/shared';
import { Sparkles } from 'lucide-react';
import { useId, useState } from 'react';
import { toast } from 'sonner';

import { DueDatePicker } from '@/components/tasks/due-date-picker';
import { rememberProject } from '@/components/tasks/last-project';
import { useInvalidateTasks } from '@/components/tasks/use-task-mutations';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { getErrorMessage } from '@/lib/api-error';
import { PRIORITY_LABEL } from '@/lib/tasks';

function confidence(c: number): { label: string; variant: 'mint' | 'butter' | 'coral' } {
  if (c >= 0.8) return { label: 'Confident', variant: 'mint' };
  if (c >= 0.5) return { label: 'Fairly sure', variant: 'butter' };
  return { label: 'Unsure, check it', variant: 'coral' };
}

/**
 * The AI's reading of a sentence, for review. Every field can be changed;
 * nothing exists until "Create task", which goes through the normal
 * POST /tasks. With no project read from the sentence, the quick-add bar's
 * project is used; on a project page that project is fixed.
 */
export function ParsedTaskDialog({
  parsed,
  sentence,
  fallbackProjectId,
  fixedProjectId,
  onClose,
  onCreated,
}: {
  parsed: ParsedTask;
  sentence: string;
  fallbackProjectId: string | null;
  fixedProjectId?: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const ids = {
    title: useId(),
    project: useId(),
    due: useId(),
    priority: useId(),
    estimate: useId(),
    notes: useId(),
  };
  const projects = useListProjects({ pageSize: 100 }, { query: { enabled: !fixedProjectId } });
  const [title, setTitle] = useState(parsed.title);
  const [projectId, setProjectId] = useState(
    fixedProjectId ?? parsed.projectId ?? fallbackProjectId ?? '',
  );
  const [dueAt, setDueAt] = useState<string | null>(parsed.dueAt);
  const [priority, setPriority] = useState<TaskPriority>(parsed.priority ?? 'medium');
  const [estimate, setEstimate] = useState(
    parsed.estimatedMinutes ? String(parsed.estimatedMinutes) : '',
  );
  const [notes, setNotes] = useState(parsed.description ?? '');
  const create = useCreateTask();
  const invalidate = useInvalidateTasks();
  const sure = confidence(parsed.confidence);
  const minutes = estimate.trim() === '' ? undefined : Number(estimate);
  const estimateOk =
    minutes === undefined || (Number.isInteger(minutes) && minutes >= 1 && minutes <= 10_000);
  const canCreate = title.trim() !== '' && projectId !== '' && estimateOk && !create.isPending;

  async function submit() {
    if (!canCreate) return;
    try {
      await create.mutateAsync({
        data: {
          projectId,
          title: title.trim(),
          description: notes.trim() || undefined,
          dueAt: dueAt ?? undefined,
          priority,
          estimatedMinutes: minutes,
        },
      });
      if (!fixedProjectId) rememberProject(projectId);
      toast.success('Task added', { description: title.trim() });
      onCreated();
      await invalidate();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-4 text-lilac" strokeWidth={1.8} aria-hidden /> Review task
          </DialogTitle>
          <DialogDescription>“{sentence}”</DialogDescription>
        </DialogHeader>

        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          className="flex flex-col gap-5"
        >
          <div className="flex flex-wrap items-center gap-2 rounded-[14px] bg-raised px-3.5 py-2.5 text-[13px] text-ink-soft">
            <Badge variant={sure.variant}>{sure.label}</Badge>
            <span className="min-w-0 flex-1">{parsed.rationale}</span>
          </div>

          <Field>
            <FieldLabel htmlFor={ids.title}>Title</FieldLabel>
            <Input
              id={ids.title}
              value={title}
              maxLength={300}
              onChange={(e) => {
                setTitle(e.target.value);
              }}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            {!fixedProjectId && (
              <Field>
                <FieldLabel htmlFor={ids.project}>Project</FieldLabel>
                <NativeSelect
                  id={ids.project}
                  value={projectId}
                  onChange={(e) => {
                    setProjectId(e.target.value);
                  }}
                >
                  <option value="" disabled>
                    {projects.isPending ? 'Loading…' : 'Pick a project'}
                  </option>
                  {projects.data?.items.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </NativeSelect>
                {!parsed.projectId && (
                  <FieldDescription>No project in the sentence.</FieldDescription>
                )}
              </Field>
            )}
            <Field>
              <FieldLabel htmlFor={ids.due}>Due</FieldLabel>
              <DueDatePicker id={ids.due} value={dueAt} onChange={setDueAt} />
            </Field>
            <Field>
              <FieldLabel htmlFor={ids.priority}>Priority</FieldLabel>
              <NativeSelect
                id={ids.priority}
                value={priority}
                onChange={(e) => {
                  setPriority(e.target.value as TaskPriority);
                }}
              >
                {TASK_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABEL[p]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field data-invalid={!estimateOk}>
              <FieldLabel htmlFor={ids.estimate}>Estimate (minutes)</FieldLabel>
              <Input
                id={ids.estimate}
                inputMode="numeric"
                value={estimate}
                placeholder="Optional"
                aria-invalid={!estimateOk}
                onChange={(e) => {
                  setEstimate(e.target.value);
                }}
              />
            </Field>
          </div>

          <Field>
            <FieldLabel htmlFor={ids.notes}>Notes</FieldLabel>
            <Textarea
              id={ids.notes}
              value={notes}
              maxLength={5000}
              className="min-h-16"
              onChange={(e) => {
                setNotes(e.target.value);
              }}
            />
          </Field>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canCreate}>
              {create.isPending ? 'Creating…' : 'Create task'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
