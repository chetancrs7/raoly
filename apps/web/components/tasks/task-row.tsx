'use client';

import type { Task } from '@pm/shared';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useState } from 'react';

import { isClosed } from '@/lib/tasks';
import { cn } from '@/lib/utils';

import { TaskActionsMenu } from './task-actions-menu';
import { TaskCheckbox } from './task-checkbox';
import { DuePill, PriorityChip, StatusChip, TagChips } from './task-chips';

/**
 * One Google Tasks–style row (Tasks.html / Project.html): round checkbox,
 * title with its notes underneath, chips, due pill, and a hover menu.
 * Subtasks sit indented below and can be folded away.
 */
export function TaskRow({ task, subtasks = [] }: { task: Task; subtasks?: Task[] }) {
  const [expanded, setExpanded] = useState(true);
  const hasSubtasks = subtasks.length > 0;
  const subtasksId = `subtasks-${task.id}`;

  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.16, ease: [0.2, 0.8, 0.2, 1] }}
      className="border-t border-[#1F1F1F] first:border-t-0"
    >
      <RowBody task={task}>
        {hasSubtasks && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={subtasksId}
            onClick={() => {
              setExpanded((v) => !v);
            }}
            className="inline-flex items-center gap-1 rounded-chip px-1.5 py-0.5 text-xs text-ink-muted transition-colors duration-160 hover:bg-raised hover:text-ink"
          >
            <ChevronDown
              aria-hidden
              strokeWidth={1.8}
              className={cn(
                'size-3.5 transition-transform duration-160',
                !expanded && '-rotate-90',
              )}
            />
            {subtasks.filter((s) => s.status === 'done').length}/{subtasks.length} subtasks
          </button>
        )}
      </RowBody>

      <AnimatePresence initial={false}>
        {hasSubtasks && expanded && (
          <motion.ul
            id={subtasksId}
            aria-label={`Subtasks of ${task.title}`}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
            className="overflow-hidden"
          >
            {subtasks.map((s) => (
              <li key={s.id}>
                <RowBody task={s} indent />
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </motion.li>
  );
}

function RowBody({
  task,
  indent = false,
  children,
}: {
  task: Task;
  indent?: boolean;
  children?: React.ReactNode;
}) {
  const closed = isClosed(task);
  // Status worth calling out; open/done already show in the checkbox.
  const showStatus =
    task.status === 'in_progress' || task.status === 'blocked' || task.status === 'cancelled';
  const showPriority = task.priority === 'high' || task.priority === 'urgent';

  return (
    <div
      className={cn(
        'group flex items-start gap-3.5 py-3 pr-3 transition-colors duration-160 hover:bg-white/[0.02] sm:pr-4',
        indent ? 'pl-14' : 'pl-5',
      )}
    >
      <TaskCheckbox task={task} size={indent ? 'sm' : 'md'} className="mt-px" />
      <div className="min-w-0 flex-1">
        <Link
          href={`/tasks/${task.id}`}
          className={cn(
            'text-[15px] leading-snug hover:underline hover:underline-offset-4',
            indent && 'text-sm',
            closed && 'text-ink-faint line-through',
          )}
        >
          {task.title}
        </Link>
        {task.description && (
          <p className="mt-0.5 line-clamp-1 text-[13px] text-ink-muted">{task.description}</p>
        )}
        {/* empty:hidden drops the row when there is nothing to show. */}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 empty:hidden">
          {showStatus && <StatusChip status={task.status} />}
          {showPriority && <PriorityChip priority={task.priority} />}
          <TagChips tags={task.tags} />
          {children}
        </div>
      </div>
      {!closed && <DuePill task={task} className="mt-px" />}
      <TaskActionsMenu
        task={task}
        className="opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100 sm:aria-expanded:opacity-100"
      />
    </div>
  );
}
