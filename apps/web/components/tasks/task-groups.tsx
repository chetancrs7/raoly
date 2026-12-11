'use client';

import type { Project, Task } from '@pm/shared';
import { AnimatePresence } from 'motion/react';
import Link from 'next/link';

import { useFirstPaint } from '@/components/motion/stagger';
import { ProjectDot } from '@/components/projects/project-dot';
import { nestTasks } from '@/lib/tasks';
import type { TasksDensity } from '@/lib/tasks-density';

import { TaskRow } from './task-row';

/**
 * Tasks grouped into one card per project (Tasks.html), in the order the
 * projects come from the API. Tasks of a project that isn't in `projects`
 * (e.g. archived) are grouped under "Other projects".
 */
export type TaskGroupData = {
  key: string;
  project: Project | null;
  tasks: Task[];
  rows: ReturnType<typeof nestTasks>;
};

/** The cards and their rows, in display order (J/K walks the same order). */
export function groupTasks(tasks: Task[], projects: Project[]): TaskGroupData[] {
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
  const groups: Omit<TaskGroupData, 'rows'>[] = [
    ...known.map((p) => ({ key: p.id, project: p, tasks: byProject.get(p.id) ?? [] })),
    ...(orphans.length > 0 ? [{ key: 'other', project: null, tasks: orphans }] : []),
  ];
  return groups.map((g) => ({ ...g, rows: nestTasks(g.tasks) }));
}

export function TaskGroups({
  tasks,
  groups,
  density = 'comfortable',
  activeId,
}: {
  tasks: Task[];
  groups: TaskGroupData[];
  density?: TasksDensity;
  /** The row J/K is on. */
  activeId?: string | null;
}) {
  // One stagger down the whole page, not one per card: each group starts
  // where the one above it ended.
  const firstPaint = useFirstPaint(tasks.length > 0);
  let offset = 0;

  return (
    <div className="flex flex-col gap-4">
      {groups.map((g) => {
        const { rows } = g;
        const start = offset;
        offset += rows.length;
        return (
          <TaskGroup
            key={g.key}
            project={g.project}
            tasks={g.tasks}
            rows={rows}
            density={density}
            enterFrom={firstPaint ? start : undefined}
            activeId={activeId}
          />
        );
      })}
    </div>
  );
}

function TaskGroup({
  project,
  tasks,
  rows,
  density,
  enterFrom,
  activeId,
}: {
  project: Project | null;
  tasks: Task[];
  rows: ReturnType<typeof nestTasks>;
  density: TasksDensity;
  /** Set while the page first shows: this card's first row's place in the stagger. */
  enterFrom?: number;
  activeId?: string | null;
}) {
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
        <AnimatePresence>
          {rows.map(({ task, subtasks }, i) => (
            <TaskRow
              key={task.id}
              task={task}
              subtasks={subtasks}
              density={density}
              active={task.id === activeId}
              enterIndex={enterFrom === undefined ? undefined : enterFrom + i}
            />
          ))}
        </AnimatePresence>
      </ul>
    </section>
  );
}
