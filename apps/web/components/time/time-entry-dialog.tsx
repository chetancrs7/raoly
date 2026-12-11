'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useListProjects, useUpdateTimeEntry } from '@pm/api-client';
import { type TimeEntry, zId } from '@pm/shared';
import { format, parseISO } from 'date-fns';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { rememberedProject, rememberProject } from '@/components/tasks/last-project';
import { TaskSelect } from '@/components/timer/task-select';
import { useInvalidateTime } from '@/components/timer/use-timer';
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
import { Textarea } from '@/components/ui/textarea';
import { getErrorMessage } from '@/lib/api-error';
import { formatDuration, parseDuration } from '@/lib/time-format';
import { QUEUED_DESCRIPTION, useOfflineMutation } from '@/lib/use-offline-mutation';

const MAX_MINUTES = 24 * 60; // the API caps a manual entry at 24h

const formSchema = z.object({
  projectId: z.string().pipe(zId),
  taskId: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Pick a date' }),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, { error: 'Pick a start time' }),
  duration: z.string().refine(
    (v) => {
      const m = parseDuration(v);
      return m !== null && m <= MAX_MINUTES;
    },
    { error: 'Like 1h 30m, 1.5h or 90 (at most 24h)' },
  ),
  description: z.string().trim().max(2000, { error: 'Keep it under 2,000 characters' }),
  isBillable: z.boolean(),
});
type FormInput = z.input<typeof formSchema>;
type FormValues = z.output<typeof formSchema>;

function toFormValues(entry?: TimeEntry): FormInput {
  // New entries start "now", rounded down to 5 minutes, in the last project used.
  const start = entry ? parseISO(entry.startedAt) : new Date();
  if (!entry) start.setMinutes(start.getMinutes() - (start.getMinutes() % 5), 0, 0);
  return {
    projectId: entry?.projectId ?? rememberedProject() ?? '',
    taskId: entry?.taskId ?? '',
    date: format(start, 'yyyy-MM-dd'),
    startTime: format(start, 'HH:mm'),
    duration: entry ? formatDuration(entry.durationMinutes) : '',
    description: entry?.description ?? '',
    isBillable: entry?.isBillable ?? true,
  };
}

/**
 * Log time by hand, or edit an entry (manual or timer). Date and start time
 * are separate native inputs; the duration takes "1h 30m", "1.5h", "90" or
 * "1:30". An entry's project and task are fixed once saved (the API has no
 * way to move it), so edit mode shows them read-only.
 */
export function TimeEntryDialog({
  open,
  onOpenChange,
  entry,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entry?: TimeEntry;
}) {
  const isEdit = entry !== undefined;
  // Logging works offline too (editing needs the connection): queued, and
  // sent when it's back.
  const create = useOfflineMutation();
  const update = useUpdateTimeEntry();
  const invalidate = useInvalidateTime();
  const projects = useListProjects({ pageSize: 100 }, { query: { enabled: open } });

  const form = useForm<FormInput, unknown, FormValues>({
    resolver: zodResolver(formSchema, {
      error: (issue) => (issue.path?.[0] === 'projectId' ? 'Pick a project' : undefined),
    }),
    defaultValues: toFormValues(entry),
  });
  const {
    register,
    control,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = form;

  useEffect(() => {
    if (open) reset(toFormValues(entry));
  }, [open, entry, reset]);

  const projectId = watch('projectId');
  const parsed = parseDuration(watch('duration'));
  const project = projects.data?.items.find((p) => p.id === projectId);
  // A remembered project may since have been archived: fall back to "pick one".
  useEffect(() => {
    if (!isEdit && projectId && projects.data && !project) setValue('projectId', '');
  }, [isEdit, projectId, projects.data, project, setValue]);

  async function onSubmit(values: FormValues) {
    const startedAt = new Date(`${values.date}T${values.startTime}:00`).toISOString();
    const durationMinutes = parseDuration(values.duration) ?? 0;
    // Set when the entry was queued offline: then there's nothing to refetch
    // (reads are paused until the connection is back, and the sync refetches).
    let queued = false;
    try {
      if (isEdit) {
        await update.mutateAsync({
          id: entry.id,
          data: {
            description: values.description || null,
            isBillable: values.isBillable,
            startedAt,
            durationMinutes,
          },
        });
        toast.success('Entry updated', { description: formatDuration(durationMinutes) });
      } else {
        ({ queued } = await create.mutate({
          kind: 'log-time',
          payload: {
            mode: 'manual',
            projectId: values.projectId,
            taskId: values.taskId || undefined,
            description: values.description || undefined,
            startedAt,
            durationMinutes,
            isBillable: values.isBillable,
          },
        }));
        rememberProject(values.projectId);
        toast.success(queued ? 'Time saved' : 'Time logged', {
          description: queued
            ? `${formatDuration(durationMinutes)} · ${QUEUED_DESCRIPTION}`
            : `${formatDuration(durationMinutes)} · ${project?.name ?? ''}`,
        });
      }
      onOpenChange(false);
      if (!queued) await invalidate();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  const pending = isSubmitting || create.isPending || update.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit entry' : 'Manual entry'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? `In ${project?.name ?? 'its project'}. The change is recorded in the audit log.`
              : 'Log time you forgot to track.'}
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          onSubmit={(e) => void form.handleSubmit(onSubmit)(e)}
          className="flex flex-col gap-5"
        >
          <div className="-mx-1 flex max-h-[min(60vh,560px)] flex-col gap-5 overflow-y-auto px-1 pb-1">
            {!isEdit && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={Boolean(errors.projectId)}>
                  <FieldLabel htmlFor="entry-project">Project</FieldLabel>
                  <NativeSelect
                    id="entry-project"
                    aria-invalid={Boolean(errors.projectId)}
                    {...register('projectId', {
                      onChange: () => {
                        setValue('taskId', '');
                      },
                    })}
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
                  <FieldError errors={[errors.projectId]} />
                </Field>
                <Controller
                  control={control}
                  name="taskId"
                  render={({ field }) => (
                    <Field>
                      <FieldLabel htmlFor="entry-task">
                        Task <span className="font-normal text-ink-faint">(optional)</span>
                      </FieldLabel>
                      <TaskSelect
                        id="entry-task"
                        projectId={projectId}
                        value={field.value}
                        onChange={field.onChange}
                        className="min-w-0"
                      />
                    </Field>
                  )}
                />
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-3">
              <Field data-invalid={Boolean(errors.date)}>
                <FieldLabel htmlFor="entry-date">Date</FieldLabel>
                <Input id="entry-date" type="date" {...register('date')} />
                <FieldError errors={[errors.date]} />
              </Field>
              <Field data-invalid={Boolean(errors.startTime)}>
                <FieldLabel htmlFor="entry-start">Started at</FieldLabel>
                <Input id="entry-start" type="time" {...register('startTime')} />
                <FieldError errors={[errors.startTime]} />
              </Field>
              <Field data-invalid={Boolean(errors.duration)}>
                <FieldLabel htmlFor="entry-duration">Duration</FieldLabel>
                <Input
                  id="entry-duration"
                  placeholder="1h 30m"
                  autoComplete="off"
                  autoFocus={isEdit}
                  aria-invalid={Boolean(errors.duration)}
                  aria-describedby="entry-duration-hint"
                  {...register('duration')}
                />
                <FieldDescription id="entry-duration-hint">
                  {parsed !== null ? `= ${formatDuration(parsed)}` : '1h 30m · 1.5h · 90'}
                </FieldDescription>
                <FieldError errors={[errors.duration]} />
              </Field>
            </div>

            <Field data-invalid={Boolean(errors.description)}>
              <FieldLabel htmlFor="entry-description">
                What did you do? <span className="font-normal text-ink-faint">(optional)</span>
              </FieldLabel>
              <Textarea id="entry-description" rows={2} {...register('description')} />
              <FieldError errors={[errors.description]} />
            </Field>

            <label className="flex w-fit cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-[18px] accent-mint"
                {...register('isBillable')}
              />
              Billable
            </label>
          </div>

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
              {pending ? 'Saving…' : isEdit ? 'Save changes' : 'Log time'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
