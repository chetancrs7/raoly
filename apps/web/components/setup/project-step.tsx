'use client';

import { useCreateProject, useCreateTask } from '@pm/api-client';
import { zCreateProjectInput } from '@pm/shared';
import { CircleCheck, Loader2, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type SubmitEvent, useId, useRef, useState } from 'react';
import { toast } from 'sonner';

import { authButton, authInput, authLabel } from '@/components/auth/auth-card';
import { DEFAULT_PROJECT_COLOR } from '@/components/projects/project-dot';
import { useInvalidateProjects } from '@/components/projects/use-invalidate-projects';
import { rememberProject } from '@/components/tasks/last-project';
import { useInvalidateTasks } from '@/components/tasks/use-task-mutations';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { getErrorMessage } from '@/lib/api-error';

import { filledTasks, useSetup } from './setup-context';

const MAX_TASKS = 5;
const MAX_TITLE = 300;

/** Step 3: a project and its first tasks, or neither. */
export function ProjectStep() {
  const router = useRouter();
  const id = useId();
  const { project, setProject } = useSetup();
  const createProject = useCreateProject();
  const createTask = useCreateTask();
  const invalidateProjects = useInvalidateProjects();
  const invalidateTasks = useInvalidateTasks();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  // What a failed attempt already created, so trying again doesn't repeat it.
  const saved = useRef<{ projectId: string; tasks: number } | null>(null);

  function setTask(index: number, title: string) {
    setProject({ ...project, tasks: project.tasks.map((t, i) => (i === index ? title : t)) });
  }

  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = zCreateProjectInput.shape.name.safeParse(project.name);
    if (!name.success) {
      setError(
        project.name.trim() === ''
          ? 'Give the project a name'
          : 'Keep the name under 120 characters',
      );
      return;
    }
    const tasks = filledTasks(project.tasks);
    setBusy(true);
    try {
      if (!saved.current) {
        const { id: projectId } = await createProject.mutateAsync({
          data: { name: name.data, color: DEFAULT_PROJECT_COLOR },
        });
        saved.current = { projectId, tasks: 0 };
      }
      const progress = saved.current;
      // One at a time, so they keep their order.
      for (const title of tasks.slice(progress.tasks)) {
        await createTask.mutateAsync({ data: { projectId: progress.projectId, title } });
        progress.tasks += 1;
      }
      rememberProject(progress.projectId);
      setProject({ name: name.data, tasks, created: true });
      await Promise.all([invalidateProjects(), invalidateTasks()]);
      // replace: going back must not offer to create it twice.
      router.replace('/welcome/done');
    } catch (err) {
      toast.error(getErrorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-5">
      <Field data-invalid={error !== null}>
        <FieldLabel htmlFor={id} className={authLabel}>
          Project name
        </FieldLabel>
        <Input
          id={id}
          placeholder="Website relaunch"
          value={project.name}
          disabled={busy}
          aria-invalid={error !== null}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => {
            setProject({ ...project, name: e.target.value });
            setError(null);
          }}
          className={authInput}
        />
        {error && (
          <FieldError id={`${id}-error`} className="text-[13px]">
            {error}
          </FieldError>
        )}
      </Field>

      <div className="flex flex-col gap-2">
        <span id={`${id}-tasks`} className={authLabel}>
          First tasks <span className="font-normal text-ink-faint">(optional)</span>
        </span>
        <ul ref={list} aria-labelledby={`${id}-tasks`} className="flex flex-col gap-2">
          {project.tasks.map((title, i) => (
            <li key={i} className="relative">
              <CircleCheck
                className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-ink-faint"
                strokeWidth={1.6}
                aria-hidden
              />
              <Input
                aria-label={`Task ${String(i + 1)}`}
                placeholder={['Agree the sitemap', 'Draft homepage copy'][i]}
                maxLength={MAX_TITLE}
                value={title}
                disabled={busy}
                onChange={(e) => {
                  setTask(i, e.target.value);
                }}
                className={`${authInput} pl-[46px]`}
              />
            </li>
          ))}
        </ul>
        {project.tasks.length < MAX_TASKS && (
          <Button
            type="button"
            variant="dashed"
            disabled={busy}
            onClick={() => {
              setProject({ ...project, tasks: [...project.tasks, ''] });
              // After React has drawn the new row.
              requestAnimationFrame(() => {
                list.current?.querySelector<HTMLInputElement>('li:last-child input')?.focus();
              });
            }}
            className="h-[50px] w-full justify-start gap-3 bg-canvas px-4 text-[15px] font-normal text-ink-faint [&_svg]:size-[18px]"
          >
            <Plus strokeWidth={1.6} aria-hidden />
            Add another task
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <Button type="submit" className={authButton} disabled={busy}>
          {busy && <Loader2 className="animate-spin" aria-hidden />}
          {busy ? 'Creating…' : 'Create project'}
        </Button>
        {!busy && (
          <Button asChild variant="ghost" className={authButton}>
            <Link href="/welcome/done">Skip for now</Link>
          </Button>
        )}
      </div>
    </form>
  );
}
