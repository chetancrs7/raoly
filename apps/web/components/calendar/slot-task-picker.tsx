'use client';

import { useListProjects } from '@pm/api-client';
import type { Task } from '@pm/shared';
import { format } from 'date-fns';
import { Search } from 'lucide-react';
import { type KeyboardEvent, useId, useMemo, useState } from 'react';

import { ProjectDot } from '@/components/projects/project-dot';
import { PriorityChip } from '@/components/tasks/task-chips';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { formatDue } from '@/lib/tasks';
import { cn } from '@/lib/utils';

import { useUnscheduledTasks } from './unscheduled-tray';

/**
 * Click an empty slot: pick which unscheduled task gets it (searchable by
 * title or project), then the block dialog opens prefilled with the slot.
 * Arrow keys move through the list; Enter picks.
 */
export function SlotTaskPicker({
  slot,
  onOpenChange,
  onPick,
}: {
  slot: Date;
  onOpenChange: (open: boolean) => void;
  onPick: (task: Task) => void;
}) {
  const { list, tasks } = useUnscheduledTasks();
  const projects = useListProjects({ pageSize: 100 });
  const projectById = useMemo(
    () => new Map((projects.data?.items ?? []).map((p) => [p.id, p])),
    [projects.data],
  );
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listId = useId();

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tasks;
    return tasks.filter((t) =>
      `${t.title} ${projectById.get(t.projectId)?.name ?? ''}`.toLowerCase().includes(q),
    );
  }, [tasks, query, projectById]);
  const current = Math.min(active, Math.max(0, matches.length - 1));
  const currentTask = matches.at(current);

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((current + step + matches.length) % Math.max(1, matches.length));
    } else if (e.key === 'Enter') {
      if (currentTask) {
        e.preventDefault();
        onPick(currentTask);
      }
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md gap-3">
        <DialogHeader>
          <DialogTitle>Block time</DialogTitle>
          <DialogDescription>Pick a task for {format(slot, 'EEE d MMM, HH:mm')}</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint"
            strokeWidth={1.6}
            aria-hidden
          />
          <Input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Search tasks…"
            aria-label="Search unscheduled tasks"
            aria-controls={listId}
            aria-activedescendant={currentTask ? `${listId}-${currentTask.id}` : undefined}
            className="pl-9"
          />
        </div>
        <ul
          id={listId}
          role="listbox"
          aria-label="Unscheduled tasks"
          className="-mx-1 flex max-h-72 flex-col gap-0.5 overflow-y-auto"
        >
          {list.isPending ? (
            <li className="px-3 py-2 text-[13px] text-ink-muted">Loading tasks…</li>
          ) : matches.length === 0 ? (
            <li className="px-3 py-2 text-[13px] text-ink-muted">
              {tasks.length === 0 ? 'No unscheduled tasks.' : 'No task matches.'}
            </li>
          ) : (
            matches.map((t, i) => {
              const due = formatDue(t.dueAt, t.status);
              const project = projectById.get(t.projectId);
              return (
                <li
                  key={t.id}
                  id={`${listId}-${t.id}`}
                  role="option"
                  aria-selected={i === current}
                  onMouseEnter={() => {
                    setActive(i);
                  }}
                  onClick={() => {
                    onPick(t);
                  }}
                  className={cn(
                    'flex cursor-pointer items-center gap-2.5 rounded-[10px] px-3 py-2 text-[13px]',
                    i === current && 'bg-raised',
                  )}
                >
                  <ProjectDot color={project?.color ?? null} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{t.title}</span>
                    {project && (
                      <span className="block truncate text-xs text-ink-faint">{project.name}</span>
                    )}
                  </span>
                  <PriorityChip priority={t.priority} />
                  {due && (
                    <span
                      className={cn(
                        'shrink-0 text-xs',
                        due.tone === 'overdue' ? 'text-coral' : 'text-ink-faint',
                      )}
                    >
                      {due.label}
                    </span>
                  )}
                </li>
              );
            })
          )}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
