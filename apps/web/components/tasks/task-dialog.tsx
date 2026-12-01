'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useCreateTask, useListProjects, useListTasks, useUpdateTask } from '@pm/api-client';
import { type Task, TASK_PRIORITIES, TASK_STATUSES, zCreateTaskInput, zId } from '@pm/shared';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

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
import { PRIORITY_LABEL, STATUS_LABEL } from '@/lib/tasks';

import { DueDatePicker } from './due-date-picker';
import { rememberedProject, rememberProject } from './last-project';
import { useInvalidateTasks } from './use-task-mutations';

const { title, description } = zCreateTaskInput.shape;

/** Field rules come from @pm/shared; estimate and tags are typed as text and converted. */
const formSchema = z.object({
  projectId: z.string().pipe(zId),
  parentTaskId: z.string(),
  title,
  description,
  priority: z.enum(TASK_PRIORITIES),
  status: z.enum(TASK_STATUSES),
  estimate: z
    .string()
    .trim()
    .refine((v) => v === '' || (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 10_000), {
      error: 'Whole minutes, 1 to 10,000',
    }),
  dueAt: z.string().nullable(),
  tags: z
    .string()
    .refine((v) => parseTags(v).length <= 20, { error: 'At most 20 tags' })
    .refine((v) => parseTags(v).every((t) => t.length <= 40), {
      error: 'Each tag is at most 40 characters',
    }),
});
type FormInput = z.input<typeof formSchema>;
type FormValues = z.output<typeof formSchema>;

function parseTags(v: string): string[] {
  return [
    ...new Set(
      v
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  ];
}

const friendlyError: z.core.$ZodErrorMap = (issue) => {
  const field = issue.path?.[0];
  if (field === 'projectId') return 'Pick a project';
  if (field === 'title' && issue.code === 'too_small') return 'Give the task a title';
  if (field === 'title' && issue.code === 'too_big') return 'Keep the title under 300 characters';
  if (field === 'description' && issue.code === 'too_big') {
    return 'Keep the description under 5,000 characters';
  }
  return undefined;
};

function toFormValues(task?: Task, projectId?: string, parentTaskId?: string): FormInput {
  return {
    projectId: task?.projectId ?? projectId ?? '',
    parentTaskId: task?.parentTaskId ?? parentTaskId ?? '',
    title: task?.title ?? '',
    description: task?.description ?? '',
    priority: task?.priority ?? 'medium',
    status: task?.status ?? 'todo',
    estimate: task?.estimatedMinutes == null ? '' : String(task.estimatedMinutes),
    dueAt: task?.dueAt ?? null,
    tags: task?.tags?.join(', ') ?? '',
  };
}

/**
 * Create and edit in one dialog: `task` set → edit. A task's project and
 * parent are fixed once it exists (moving tasks needs its own flow), so edit
 * mode shows them read-only and leaves them out of the PATCH.
 */
export function TaskDialog({
  open,
  onOpenChange,
  task,
  defaultProjectId,
  defaultParentTaskId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task?: Task;
  defaultProjectId?: string;
  defaultParentTaskId?: string;
}) {
  const isEdit = task !== undefined;
  const create = useCreateTask();
  const update = useUpdateTask();
  const invalidate = useInvalidateTasks();
  const projects = useListProjects({ pageSize: 100 }, { query: { enabled: open } });

  const form = useForm<FormInput, unknown, FormValues>({
    resolver: zodResolver(formSchema, { error: friendlyError }),
    defaultValues: toFormValues(task, defaultProjectId, defaultParentTaskId),
  });
  const {
    register,
    control,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = form;

  // Every opening starts from the current task (or the defaults).
  useEffect(() => {
    if (open) {
      reset(toFormValues(task, defaultProjectId ?? rememberedProject(), defaultParentTaskId));
    }
  }, [open, task, defaultProjectId, defaultParentTaskId, reset]);

  const projectId = watch('projectId');
  // A remembered project may since have been archived: fall back to "pick one".
  const knownProject = projects.data?.items.some((p) => p.id === projectId);
  useEffect(() => {
    if (!isEdit && projectId !== '' && knownProject === false) form.setValue('projectId', '');
  }, [isEdit, projectId, knownProject, form]);
  // Parents must be top-level tasks of the same project (nesting stops at two levels).
  const roots = useListTasks(
    { projectId, rootOnly: true, pageSize: 100 },
    { query: { enabled: open && !isEdit && projectId !== '' } },
  );
  const project = projects.data?.items.find((p) => p.id === (task?.projectId ?? projectId));
  const parent = isEdit && task.parentTaskId ? task.parentTaskId : null;

  async function onSubmit(values: FormValues) {
    const tags = parseTags(values.tags);
    const estimatedMinutes = values.estimate === '' ? undefined : Number(values.estimate);
    try {
      if (isEdit) {
        await update.mutateAsync({
          id: task.id,
          data: {
            title: values.title,
            description: values.description ?? '', // '' clears it
            priority: values.priority,
            status: values.status,
            estimatedMinutes, // blank keeps the current estimate
            dueAt: values.dueAt ?? undefined,
            tags, // [] clears them
          },
        });
        toast.success('Task updated');
      } else {
        await create.mutateAsync({
          data: {
            projectId: values.projectId,
            parentTaskId: values.parentTaskId || undefined,
            title: values.title,
            description: values.description || undefined,
            priority: values.priority,
            status: values.status,
            estimatedMinutes,
            dueAt: values.dueAt ?? undefined,
            tags: tags.length ? tags : undefined,
          },
        });
        rememberProject(values.projectId);
        toast.success('Task created', { description: values.title });
      }
      onOpenChange(false);
      await invalidate();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  const pending = isSubmitting || create.isPending || update.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit task' : 'New task'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? `In ${project?.name ?? 'its project'}${parent ? ', as a subtask' : ''}.`
              : 'Add a task to a project, or as a subtask of another task.'}
          </DialogDescription>
        </DialogHeader>

        <form
          noValidate
          onSubmit={(e) => void form.handleSubmit(onSubmit)(e)}
          className="flex min-h-0 flex-col gap-5"
        >
          {/* Fields scroll; the footer stays put on short screens. */}
          <div className="-mx-1 flex max-h-[min(60vh,560px)] flex-col gap-5 overflow-y-auto px-1 pb-1">
            {!isEdit && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={Boolean(errors.projectId)}>
                  <FieldLabel htmlFor="task-project">Project</FieldLabel>
                  <NativeSelect
                    id="task-project"
                    aria-invalid={Boolean(errors.projectId)}
                    {...register('projectId', {
                      // A parent belongs to one project; switching resets it.
                      onChange: () => {
                        form.setValue('parentTaskId', '');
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
                <Field>
                  <FieldLabel htmlFor="task-parent">
                    Parent task <span className="font-normal text-ink-faint">(optional)</span>
                  </FieldLabel>
                  <NativeSelect
                    id="task-parent"
                    disabled={projectId === ''}
                    {...register('parentTaskId')}
                  >
                    <option value="">None — top-level task</option>
                    {roots.data?.items.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
              </div>
            )}

            <Field data-invalid={Boolean(errors.title)}>
              <FieldLabel htmlFor="task-title">Title</FieldLabel>
              <Input
                id="task-title"
                autoFocus
                placeholder="Fix OAuth redirect on Safari"
                aria-invalid={Boolean(errors.title)}
                {...register('title')}
              />
              <FieldError errors={[errors.title]} />
            </Field>

            <Field data-invalid={Boolean(errors.description)}>
              <FieldLabel htmlFor="task-description">
                Notes <span className="font-normal text-ink-faint">(optional)</span>
              </FieldLabel>
              <Textarea
                id="task-description"
                rows={3}
                aria-invalid={Boolean(errors.description)}
                {...register('description')}
              />
              <FieldError errors={[errors.description]} />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="task-status">Status</FieldLabel>
                <NativeSelect id="task-status" {...register('status')}>
                  {TASK_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field>
                <FieldLabel htmlFor="task-priority">Priority</FieldLabel>
                <NativeSelect id="task-priority" {...register('priority')}>
                  {TASK_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {PRIORITY_LABEL[p]}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Controller
                control={control}
                name="dueAt"
                render={({ field }) => (
                  <Field>
                    <FieldLabel htmlFor="task-due">Due</FieldLabel>
                    <DueDatePicker
                      id="task-due"
                      value={field.value}
                      onChange={field.onChange}
                      // The contract can't clear a due date on update yet.
                      clearable={!isEdit || task.dueAt === null}
                    />
                    {isEdit && task.dueAt !== null && (
                      <FieldDescription>Can be moved, not cleared yet.</FieldDescription>
                    )}
                  </Field>
                )}
              />
              <Field data-invalid={Boolean(errors.estimate)}>
                <FieldLabel htmlFor="task-estimate">
                  Estimate <span className="font-normal text-ink-faint">(minutes)</span>
                </FieldLabel>
                <Input
                  id="task-estimate"
                  inputMode="numeric"
                  placeholder="60"
                  aria-invalid={Boolean(errors.estimate)}
                  {...register('estimate')}
                />
                {isEdit && task.estimatedMinutes !== null && (
                  <FieldDescription>Blank keeps the current estimate.</FieldDescription>
                )}
                <FieldError errors={[errors.estimate]} />
              </Field>
            </div>

            <Field data-invalid={Boolean(errors.tags)}>
              <FieldLabel htmlFor="task-tags">
                Tags <span className="font-normal text-ink-faint">(comma-separated)</span>
              </FieldLabel>
              <Input
                id="task-tags"
                placeholder="bug, auth"
                aria-invalid={Boolean(errors.tags)}
                {...register('tags')}
              />
              <FieldError errors={[errors.tags]} />
            </Field>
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
              {pending ? 'Saving…' : isEdit ? 'Save changes' : 'Create task'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
