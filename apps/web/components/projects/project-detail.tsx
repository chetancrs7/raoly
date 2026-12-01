'use client';

import { useGetProject } from '@pm/api-client';
import type { Project } from '@pm/shared';
import { Play } from 'lucide-react';
import Link from 'next/link';
import { useEffect } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { isNotFound } from '@/lib/api-error';

import { ProjectActionsMenu } from './project-actions-menu';
import { formatBudget, ProjectDot } from './project-dot';
import { ProjectsErrorState } from './projects-states';

// Project.html tabs. Only Tasks exists so far; the rest arrive with time
// tracking, the GitHub and Drive integrations, and health scores.
const TABS = ['Tasks', 'Time', 'GitHub', 'Files · Drive', 'Health'] as const;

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
        {TABS.map((tab) => {
          const selected = tab === 'Tasks';
          return (
            <span
              key={tab}
              role="tab"
              aria-selected={selected}
              aria-disabled={!selected}
              title={selected ? undefined : 'Coming soon'}
              className={
                selected
                  ? '-mb-px border-b-2 border-ink px-3.5 py-3 text-sm text-ink'
                  : '-mb-px cursor-not-allowed border-b-2 border-transparent px-3.5 py-3 text-sm text-ink-faint'
              }
            >
              {tab}
            </span>
          );
        })}
      </div>

      <section
        role="tabpanel"
        aria-label="Tasks"
        className="w-full max-w-[760px] rounded-card border border-border bg-surface px-5 py-6"
      >
        <h2 className="font-display text-xl font-medium">{project.name}</h2>
        <p className="mt-2 text-sm text-ink-muted">Tasks for this project are coming soon.</p>
      </section>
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
