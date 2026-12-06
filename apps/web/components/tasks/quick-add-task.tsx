'use client';

import { useCreateTask, useGetAiStatus, useListProjects, useParseTask } from '@pm/api-client';
import { type ParsedTask, zCreateTaskInput, zParseTaskInput } from '@pm/shared';
import { ChevronDown, Loader2, Plus, Sparkles } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useId, useState } from 'react';
import { toast } from 'sonner';

import { ParsedTaskDialog } from '@/components/ai/parsed-task-dialog';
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
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getErrorMessage } from '@/lib/api-error';
import { cn } from '@/lib/utils';

import { DueDatePicker } from './due-date-picker';
import { rememberedProject, rememberProject } from './last-project';
import { useInvalidateTasks } from './use-task-mutations';

/**
 * The always-visible "Add a task" bar (Tasks.html): type a title, optionally
 * pick a date and project, press Enter. Everything else can be set later in
 * the edit dialog. With `projectId` the project is fixed (project page).
 *
 * With AI on, the ✦ toggle switches to plain English ("Send the invoice to
 * Lumen Friday, high priority"): Enter asks the AI to read it and opens a
 * review dialog; nothing is created until you confirm there.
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
  const ai = useGetAiStatus({ query: { staleTime: 5 * 60_000 } });
  const parse = useParseTask();
  const aiOn = ai.data?.enabled === true;
  const [plain, setPlain] = useState(false);
  const aiMode = aiOn && plain;
  const [review, setReview] = useState<{ parsed: ParsedTask; sentence: string } | null>(null);

  // Follow the page's project filter; otherwise start from the last-used project.
  useEffect(() => {
    if (fixedProjectId) return;
    setProjectId(defaultProjectId ?? rememberedProject() ?? '');
  }, [fixedProjectId, defaultProjectId]);

  const items = projects.data?.items ?? [];
  const project = items.find((p) => p.id === projectId) ?? (fixedProjectId ? null : items.at(0));
  const targetId = fixedProjectId ?? project?.id;

  async function read() {
    const input = zParseTaskInput.safeParse({ text: title });
    if (!input.success) {
      if (title.trim() !== '') toast.error('Write a bit more (3 to 500 characters)');
      return;
    }
    try {
      const parsed = await parse.mutateAsync({ data: input.data });
      setReview({ parsed, sentence: input.data.text });
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  async function submit() {
    if (aiMode) {
      await read();
      return;
    }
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
      className={cn(
        'flex flex-wrap items-center gap-3 rounded-[18px] border bg-surface px-3.5 py-2.5 transition-colors duration-160',
        aiMode ? 'border-lilac/40' : 'border-border',
      )}
    >
      {aiOn ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-pressed={plain}
              aria-label="Write it in plain English"
              onClick={() => {
                setPlain((v) => !v);
              }}
              className={cn(
                'flex size-8 shrink-0 items-center justify-center rounded-full transition-colors duration-160 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                plain ? 'bg-lilac-tint text-lilac' : 'text-mint hover:bg-raised',
              )}
            >
              {plain ? (
                <Sparkles className="size-4" strokeWidth={1.8} aria-hidden />
              ) : (
                <Plus className="size-5" strokeWidth={1.8} aria-hidden />
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent>
            {plain
              ? 'Plain English on: the AI reads dates, priority and project'
              : 'Write it in plain English'}
          </TooltipContent>
        </Tooltip>
      ) : (
        <Plus className="size-5 shrink-0 text-mint" strokeWidth={1.8} aria-hidden />
      )}
      <label htmlFor={inputId} className="sr-only">
        {aiMode ? 'New task, in plain English' : 'New task'}
      </label>
      <input
        id={inputId}
        value={title}
        onChange={(e) => {
          setTitle(e.target.value);
        }}
        placeholder={
          aiMode
            ? 'e.g. Send the invoice to Lumen by Friday, high priority, about an hour'
            : 'Add a task'
        }
        maxLength={aiMode ? 500 : 300}
        disabled={create.isPending || parse.isPending}
        className="h-10 min-w-0 flex-[1_1_220px] bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-muted"
      />
      {!aiMode && <DueDatePicker value={dueAt} onChange={setDueAt} compact />}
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
        disabled={create.isPending || parse.isPending || title.trim() === ''}
        className={cn(title.trim() === '' && 'hidden sm:inline-flex')}
      >
        {aiMode ? (
          parse.isPending ? (
            <>
              <Loader2 className="animate-spin" strokeWidth={1.8} aria-hidden /> Reading…
            </>
          ) : (
            'Read it'
          )
        ) : create.isPending ? (
          'Adding…'
        ) : (
          'Add'
        )}
      </Button>
      {review && (
        <ParsedTaskDialog
          parsed={review.parsed}
          sentence={review.sentence}
          fixedProjectId={fixedProjectId}
          fallbackProjectId={targetId ?? null}
          onClose={() => {
            setReview(null);
          }}
          onCreated={() => {
            setReview(null);
            setTitle('');
          }}
        />
      )}
    </form>
  );
}

/** The /tasks quick-add bar, preselecting the project the page is filtered to. */
export function TasksPageQuickAdd() {
  const projectId = useSearchParams().get('projectId') ?? undefined;
  return <QuickAddTask defaultProjectId={projectId} />;
}
