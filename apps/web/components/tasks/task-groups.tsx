'use client';

import type { Project, Task } from '@pm/shared';
import { AnimatePresence } from 'motion/react';
import Link from 'next/link';

import { ProjectDot } from '@/components/projects/project-dot';
import { nestTasks } from '@/lib/tasks';
import type { TasksDensity } from '@/lib/tasks-density';

import { TaskRow } from './task-row';

/**
 * Tasks grouped into one card per project (Tasks.html), in the order the
 * projects come from the API. Tasks of a project that isn't in `projects`
 * (e.g. archived) are grouped under "Other projects".
 */
export function TaskGroups({
  tasks,
  projects,
  density = 'comfortable',
}: {
  tasks: Task[];
  projects: Project[];
  density?: TasksDensity;
}) {
  const byProject = new Map<string, Task[]>();
  for (const t of tasks) {
    const list = byProject.get(t.projectId) ?? [];
    list.push(t);
    byProject.set(t.projectId, list);
  }

  const known = projects.filter((p) => byProject.has(p.id));
  const orphans = [...byProject.entries()]
    .filter(([id]) => !projects.some((p) => p.id === id))
    .flatMap(([, list]) => list);

  return (
    <div className="flex flex-col gap-4">
      {known.map((p) => (
        <TaskGroup key={p.id} project={p} tasks={byProject.get(p.id) ?? []} density={density} />
      ))}
      {orphans.length > 0 && <TaskGroup project={null} tasks={orphans} density={density} />}
    </div>
  );
}

function TaskGroup({
  project,
  tasks,
  density,
}: {
  project: Project | null;
  tasks: Task[];
  density: TasksDensity;
}) {
  const rows = nestTasks(tasks);
  const count = tasks.length;
  const headingId = `group-${project?.id ?? 'other'}`;

  return (
    <section
      aria-labelledby={headingId}
      className="rounded-card border border-border bg-surface py-2"
    >
      <div className="flex items-center gap-2.5 px-5 py-3">
        <ProjectDot color={project?.color ?? null} className="size-3 border-[2.5px]" />
        <h2 id={headingId} className="min-w-0 flex-1 truncate font-display text-[17px] font-medium">
          {project?.name ?? 'Other projects'}
        </h2>
        <span className="text-xs text-ink-muted">
          {count} {count === 1 ? 'task' : 'tasks'}
        </span>
        {project && (
          <Link
            href={`/projects/${project.id}`}
            className="text-xs text-ink-muted transition-colors duration-160 hover:text-ink"
          >
            Open project →
          </Link>
        )}
      </div>
      <ul>
        <AnimatePresence initial={false}>
          {rows.map(({ task, subtasks }) => (
            <TaskRow key={task.id} task={task} subtasks={subtasks} density={density} />
          ))}
        </AnimatePresence>
      </ul>
    </section>
  );
}
