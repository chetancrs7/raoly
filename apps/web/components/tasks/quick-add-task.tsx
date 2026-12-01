'use client';

import { useCreateTask, useListProjects } from '@pm/api-client';
import { zCreateTaskInput } from '@pm/shared';
import { ChevronDown, Plus } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useId, useState } from 'react';
import { toast } from 'sonner';

import { ProjectDot } from '@/components/projects/project-dot';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { getErrorMessage } from '@/lib/api-error';
import { cn } from '@/lib/utils';

import { DueDatePicker } from './due-date-picker';
import { rememberedProject, rememberProject } from './last-project';
import { useInvalidateTasks } from './use-task-mutations';

/**
 * The always-visible "Add a task" bar (Tasks.html): type a title, optionally
 * pick a date and project, press Enter. Everything else can be set later in
 * the edit dialog. With `projectId` the project is fixed (project page).
 */
export function QuickAddTask({
  projectId: fixedProjectId,
  defaultProjectId,
}: {
  projectId?: string;
  /** Preselected project, e.g. from the page's project filter. */
  defaultProjectId?: string;
}) {
  const inputId = useId();
  const [title, setTitle] = useState('');
  const [dueAt, setDueAt] = useState<string | null>(null);
  const [projectId, setProjectId] = useState(fixedProjectId ?? defaultProjectId ?? '');
  const projects = useListProjects({ pageSize: 100 }, { query: { enabled: !fixedProjectId } });
  const create = useCreateTask();
  const invalidate = useInvalidateTasks();

  // Follow the page's project filter; otherwise start from the last-used project.
  useEffect(() => {
    if (fixedProjectId) return;
    setProjectId(defaultProjectId ?? rememberedProject() ?? '');
  }, [fixedProjectId, defaultProjectId]);

  const items = projects.data?.items ?? [];
  const project = items.find((p) => p.id === projectId) ?? (fixedProjectId ? null : items.at(0));
  const targetId = fixedProjectId ?? project?.id;

  async function submit() {
    const parsed = zCreateTaskInput.shape.title.safeParse(title);
    if (!parsed.success) {
      if (title.trim() !== '') toast.error('Keep the title under 300 characters');
      return;
    }
    if (!targetId) {
      toast.error('Create a project first', { description: 'Tasks belong to a project.' });
      return;
    }
    try {
      await create.mutateAsync({
        data: { projectId: targetId, title: parsed.data, dueAt: dueAt ?? undefined },
      });
      if (!fixedProjectId) rememberProject(targetId);
      setTitle('');
      setDueAt(null);
      toast.success('Task added', {
        description: fixedProjectId ? parsed.data : `${parsed.data} · ${project?.name ?? ''}`,
      });
      await invalidate();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="flex flex-wrap items-center gap-3 rounded-[18px] border border-border bg-surface px-3.5 py-2.5"
    >
      <Plus className="size-5 shrink-0 text-mint" strokeWidth={1.8} aria-hidden />
      <label htmlFor={inputId} className="sr-only">
        New task
      </label>
      <input
        id={inputId}
        value={title}
        onChange={(e) => {
          setTitle(e.target.value);
        }}
        placeholder="Add a task"
        maxLength={300}
        disabled={create.isPending}
        className="h-10 min-w-0 flex-[1_1_220px] bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-muted"
      />
      <DueDatePicker value={dueAt} onChange={setDueAt} compact />
      {!fixedProjectId && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="secondary" size="sm" className="max-w-56">
              {project && <ProjectDot color={project.color} />}
              <span className="truncate">
                {project
                  ? `Project: ${project.name}`
                  : projects.isPending
                    ? 'Loading…'
                    : 'No projects'}
              </span>
              <ChevronDown strokeWidth={1.6} aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuLabel>Add to project</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={project?.id ?? ''} onValueChange={setProjectId}>
              {items.map((p) => (
                <DropdownMenuRadioItem key={p.id} value={p.id}>
                  <ProjectDot color={p.color} />
                  <span className="truncate">{p.name}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <Button
        type="submit"
        size="sm"
        disabled={create.isPending || title.trim() === ''}
        className={cn(title.trim() === '' && 'hidden sm:inline-flex')}
      >
        {create.isPending ? 'Adding…' : 'Add'}
      </Button>
    </form>
  );
}

/** The /tasks quick-add bar, preselecting the project the page is filtered to. */
export function TasksPageQuickAdd() {
  const projectId = useSearchParams().get('projectId') ?? undefined;
  return <QuickAddTask defaultProjectId={projectId} />;
}
