'use client';

import { useListProjects } from '@pm/api-client';
import type { Project } from '@pm/shared';
import { Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

import { Skeleton } from '@/components/ui/skeleton';
import { openAppDialog } from '@/lib/keyboard/app-dialogs';
import { cn } from '@/lib/utils';

import { ProjectDot } from './project-dot';

/** docs/design: the project panel shows only on Projects pages and GitHub. */
function panelVisible(pathname: string) {
  return /^\/(projects|github)(\/|$)/.test(pathname);
}

/**
 * The 240px project panel from Sidebar.html. Lists every non-archived project
 * (the panel is navigation, so it ignores the grid's filters) and links to the
 * archived ones. Favourites from the design wait for a favourite flag in the
 * API. Below 1024px the design opens it as an overlay; that comes with the
 * mobile work, so it is hidden there for now.
 */
export function ProjectPanel() {
  const pathname = usePathname();
  if (!panelVisible(pathname)) return null;
  return (
    // Next to the rail (12px gap), as tall as it, and in view while the page scrolls.
    <div className="sticky top-0 hidden h-screen shrink-0 py-4 lg:block">
      <PanelBody pathname={pathname} />
    </div>
  );
}

function PanelBody({ pathname }: { pathname: string }) {
  const [query, setQuery] = useState('');
  const projects = useListProjects({ pageSize: 100 });
  const archived = useListProjects({ status: 'archived', pageSize: 1 });

  const q = query.trim().toLowerCase();
  const items = (projects.data?.items ?? []).filter((p) => p.name.toLowerCase().includes(q));
  const activeId = /^\/projects\/([^/]+)/.exec(pathname)?.[1];

  return (
    <aside
      aria-label="Projects"
      className="flex h-full w-60 flex-col gap-4 rounded-card border border-border bg-surface px-4 py-5"
    >
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl font-medium">
          <Link href="/projects" className="hover:text-ink-soft">
            Projects
          </Link>
        </h2>
        <button
          type="button"
          aria-label="New project"
          aria-haspopup="dialog"
          onClick={() => {
            openAppDialog('project');
          }}
          className="flex size-8 items-center justify-center rounded-chip border border-border-strong text-ink transition-colors duration-160 ease-raoly hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Plus className="size-4" strokeWidth={1.8} aria-hidden />
        </button>
      </div>

      <label className="flex h-10 shrink-0 items-center gap-2 rounded-[12px] border border-border bg-canvas px-3 text-[13px] text-ink-muted focus-within:border-ring">
        <Search className="size-4 shrink-0" strokeWidth={1.6} aria-hidden />
        <span className="sr-only">Filter projects</span>
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
          }}
          placeholder="Search projects"
          className="min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink-muted"
        />
      </label>

      {/* Takes the free height and scrolls on its own, so the button below stays put. */}
      <div className="flex min-h-0 flex-1 [scrollbar-width:thin] flex-col gap-0.5 overflow-y-auto">
        <span className="px-2 py-1 text-[11px] tracking-[0.08em] text-ink-faint uppercase">
          All projects
        </span>

        {projects.isPending && <PanelSkeleton />}
        {projects.isError && (
          <p className="px-2 py-1 text-[13px] text-coral">
            Couldn’t load projects.{' '}
            <button
              type="button"
              className="underline underline-offset-2"
              onClick={() => {
                void projects.refetch();
              }}
            >
              Retry
            </button>
          </p>
        )}
        {projects.isSuccess &&
          (items.length > 0 ? (
            <ul className="flex flex-col gap-0.5">
              {items.map((p) => (
                <PanelRow key={p.id} project={p} active={p.id === activeId} />
              ))}
            </ul>
          ) : (
            <p className="px-2 py-1 text-[13px] text-ink-faint">
              {q ? 'No matches.' : 'No projects yet.'}
            </p>
          ))}

        {archived.data && archived.data.total > 0 && (
          <Link
            href="/projects?status=archived"
            className="rounded-chip p-2 text-[13px] text-ink-faint transition-colors duration-160 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            Archived projects · {archived.data.total}
          </Link>
        )}
      </div>

      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          openAppDialog('project');
        }}
        className="flex h-11 shrink-0 items-center justify-center gap-2 rounded-control border border-dashed border-border-strong text-[13px] text-ink transition-colors duration-160 ease-raoly hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <Plus className="size-4" strokeWidth={1.8} aria-hidden /> Create new project
      </button>
    </aside>
  );
}

function PanelRow({ project, active }: { project: Project; active: boolean }) {
  return (
    <li>
      <Link
        href={`/projects/${project.id}`}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'flex items-center gap-2.5 rounded-chip p-2 text-[13px] text-ink transition-colors duration-160 ease-raoly outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
          active ? 'bg-accent' : 'hover:bg-raised',
        )}
      >
        <ProjectDot color={project.color} />
        <span className="min-w-0 flex-1 truncate">{project.name}</span>
        {project.status === 'completed' && <span className="text-[11px] text-ink-faint">Done</span>}
      </Link>
    </li>
  );
}

function PanelSkeleton() {
  return (
    <div aria-busy aria-label="Loading projects" className="flex flex-col gap-1">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="flex items-center gap-2.5 p-2">
          <Skeleton className="size-2.5 rounded-full" />
          <Skeleton className="h-3.5 flex-1" />
        </div>
      ))}
    </div>
  );
}
