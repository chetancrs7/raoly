'use client';

import type { Project } from '@pm/shared';
import Link from 'next/link';

import { Badge } from '@/components/ui/badge';

import { ProjectActionsMenu } from './project-actions-menu';
import { formatBudget, ProjectDot } from './project-dot';

/**
 * The whole card opens the project through an overlay link (absolute inset-0),
 * and the actions menu sits above it (relative z-10). Nothing interactive is
 * nested inside the <a>, which would be invalid HTML.
 */
export function ProjectCard({ project }: { project: Project }) {
  return (
    <article className="group relative flex h-full flex-col gap-3 rounded-card border border-border bg-surface p-5 transition-colors duration-160 ease-raoly focus-within:border-border-strong hover:border-border-strong hover:bg-inner-card">
      <div className="flex items-start gap-3">
        <ProjectDot color={project.color} className="mt-1.5" />
        <h2 className="min-w-0 flex-1 truncate font-display text-lg leading-snug font-medium">
          <Link
            href={`/projects/${project.id}`}
            className="outline-none after:absolute after:inset-0 after:rounded-card after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            {project.name}
          </Link>
        </h2>
        <ProjectActionsMenu
          project={project}
          className="opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100 sm:aria-expanded:opacity-100"
        />
      </div>

      {project.description && (
        <p className="line-clamp-2 text-sm leading-relaxed text-ink-muted">{project.description}</p>
      )}

      <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
        {project.status === 'completed' && <Badge variant="mint">Completed</Badge>}
        {project.status === 'archived' && <Badge variant="outline">Archived</Badge>}
        {project.budgetMinutes != null && (
          <Badge variant="sky">Budget {formatBudget(project.budgetMinutes)}</Badge>
        )}
      </div>
    </article>
  );
}
