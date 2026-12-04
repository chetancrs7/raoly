'use client';

import { useGetProject } from '@pm/api-client';
import type { Project } from '@pm/shared';
import { Play } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { DriveFilesCard } from '@/components/drive/drive-files-card';
import { ProjectGithubTab } from '@/components/github/project-github-tab';
import { ProjectHealthTab } from '@/components/health/project-health-tab';
import { ProjectTasks } from '@/components/tasks/project-tasks';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { isNotFound } from '@/lib/api-error';
import { cn } from '@/lib/utils';

import { ProjectActionsMenu } from './project-actions-menu';
import { formatBudget, ProjectDot } from './project-dot';
import { ProjectsErrorState } from './projects-states';

// Project.html tabs. Time arrives with time tracking; the rest work.
const TABS = ['Tasks', 'Time', 'GitHub', 'Files · Drive', 'Health'] as const;
type Tab = (typeof TABS)[number];
const LIVE_TABS: ReadonlySet<Tab> = new Set<Tab>(['Tasks', 'GitHub', 'Files · Drive', 'Health']);
/** `?tab=health` etc. opens a tab directly (the dashboard's health links). */
const TAB_PARAM: Partial<Record<string, Tab>> = {
  tasks: 'Tasks',
  github: 'GitHub',
  files: 'Files · Drive',
  health: 'Health',
};

export function ProjectDetail({ id }: { id: string }) {
  const { data, isPending, isError, error, refetch, isRefetching } = useGetProject(id);

  // The server-rendered <title> is generic; name the tab once data arrives.
  useEffect(() => {
    if (data) document.title = `${data.name} · Raoly`;
  }, [data]);

  if (isPending) return <ProjectDetailSkeleton />;
  if (isError) {
    if (isNotFound(error)) return <ProjectNotFound />;
    return (
      <ProjectsErrorState
        title="Couldn’t load this project"
        error={error}
        retrying={isRefetching}
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }
  return <ProjectView project={data} />;
}

function Breadcrumb({ current }: { current: string }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-ink-muted">
      <Link href="/projects" className="transition-colors duration-160 hover:text-ink">
        All projects
      </Link>
      <span aria-hidden className="mx-1.5">
        ›
      </span>
      <span aria-current="page" className="text-ink">
        {current}
      </span>
    </nav>
  );
}

function ProjectView({ project }: { project: Project }) {
  const initial = TAB_PARAM[useSearchParams().get('tab') ?? ''];
  const [tab, setTab] = useState<Tab>(initial ?? 'Tasks');
  return (
    <>
      <Breadcrumb current={project.name} />

      <header className="flex flex-wrap items-center gap-4">
        <ProjectDot color={project.color} size="lg" />
        <h1 className="min-w-0 flex-[1_1_260px] font-display text-[34px] leading-tight font-normal break-words">
          {project.name}
        </h1>
        <div className="flex items-center gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              {/* A disabled button gets no pointer events, so the tooltip
                  hangs off a focusable wrapper. */}
              <span tabIndex={0} className="rounded-control">
                <Button variant="secondary" disabled>
                  <Play strokeWidth={1.6} aria-hidden /> Start timer
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent>Comes with time tracking</TooltipContent>
          </Tooltip>
          <ProjectActionsMenu project={project} className="size-11 rounded-control" />
        </div>
      </header>

      <div className="flex max-w-[760px] flex-col gap-3">
        {project.description && (
          <p className="text-[15px] leading-relaxed text-ink-soft">{project.description}</p>
        )}
        <div className="flex flex-wrap gap-1.5">
          {project.status === 'active' && <Badge variant="butter">Active</Badge>}
          {project.status === 'completed' && <Badge variant="mint">Completed</Badge>}
          {project.status === 'archived' && <Badge variant="outline">Archived</Badge>}
          {project.budgetMinutes != null && (
            <Badge variant="sky">Budget {formatBudget(project.budgetMinutes)}</Badge>
          )}
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Project sections"
        className="flex flex-wrap gap-1 border-b border-border"
      >
        {TABS.map((t) => {
          const live = LIVE_TABS.has(t);
          const selected = t === tab;
          return (
            <button
              key={t}
              type="button"
              role="tab"
              id={`project-tab-${String(TABS.indexOf(t))}`}
              aria-selected={selected}
              aria-controls={selected ? 'project-tabpanel' : undefined}
              aria-disabled={!live}
              title={live ? undefined : 'Coming soon'}
              onClick={() => {
                if (live) setTab(t);
              }}
              className={cn(
                '-mb-px border-b-2 px-3.5 py-3 text-sm transition-colors duration-160 ease-raoly',
                selected
                  ? 'border-ink text-ink'
                  : live
                    ? 'border-transparent text-ink-muted hover:text-ink'
                    : 'cursor-not-allowed border-transparent text-ink-faint',
              )}
            >
              {t}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id="project-tabpanel"
        aria-labelledby={`project-tab-${String(TABS.indexOf(tab))}`}
        className="flex flex-col gap-5"
      >
        {tab === 'Files · Drive' ? (
          <DriveFilesCard parent="project" id={project.id} />
        ) : tab === 'Health' ? (
          <ProjectHealthTab projectId={project.id} />
        ) : tab === 'GitHub' ? (
          <ProjectGithubTab projectId={project.id} />
        ) : (
          <ProjectTasks project={project} />
        )}
      </div>
    </>
  );
}

function ProjectNotFound() {
  return (
    <>
      <Breadcrumb current="Not found" />
      <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-border-strong p-12 text-center">
        <h1 className="font-display text-2xl font-normal">Project not found</h1>
        <p className="max-w-sm text-sm text-ink-muted">
          It doesn’t exist, or it belongs to another account.
        </p>
        <Button variant="secondary" asChild className="mt-2">
          <Link href="/projects">Back to projects</Link>
        </Button>
      </div>
    </>
  );
}

function ProjectDetailSkeleton() {
  return (
    <div aria-busy aria-label="Loading project" className="flex flex-col gap-5">
      <Skeleton className="h-4 w-40" />
      <div className="flex items-center gap-4">
        <Skeleton className="size-[18px] rounded-full" />
        <Skeleton className="h-10 w-72" />
      </div>
      <Skeleton className="h-4 w-full max-w-md" />
      <Skeleton className="h-11 w-full max-w-[760px]" />
      <Skeleton className="h-40 w-full max-w-[760px] rounded-card" />
    </div>
  );
}
