'use client';

import type { Task } from '@pm/shared';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useState } from 'react';

import { DUR_FAST, EASE_OUT, enterTransition } from '@/components/motion/stagger';
import { isClosed } from '@/lib/tasks';
import type { TasksDensity } from '@/lib/tasks-density';
import { cn } from '@/lib/utils';

import { TaskActionsMenu } from './task-actions-menu';
import { TaskCheckbox } from './task-checkbox';
import { DuePill, PriorityChip, StatusChip, TagChips } from './task-chips';
import { BlockedLock } from './task-dependencies';
import { TaskSelectCheckbox, useIsTaskSelected } from './task-selection';

/**
 * One Google Tasks–style row (Tasks.html / Project.html): round checkbox,
 * title with its notes underneath, chips, due pill, and a hover menu.
 * Subtasks sit indented below and can be folded away.
 *
 * Density (the /tasks list's setting): compact is one line per task for
 * scanning (title, status, priority, due; notes and tags hidden, subtasks
 * folded); spacious gives notes two lines and more room.
 *
 * `enterIndex`: its place in a list being shown for the first time, so the
 * rows stagger in (capped); left out, the row enters at once.
 */
export function TaskRow({
  task,
  subtasks = [],
  density = 'comfortable',
  enterIndex,
  active = false,
}: {
  task: Task;
  subtasks?: Task[];
  density?: TasksDensity;
  enterIndex?: number;
  /** The row the J/K keys are on (the /tasks list). */
  active?: boolean;
}) {
  // Read once: the delay only matters for the entrance.
  const [enter] = useState(() => enterTransition(enterIndex ?? 0));
  const [expanded, setExpanded] = useState(density !== 'compact');
  const hasSubtasks = subtasks.length > 0;
  const subtasksId = `subtasks-${task.id}`;

  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0, transition: enter }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: DUR_FAST, ease: EASE_OUT }}
      data-task-id={task.id}
      data-active={active || undefined}
      className="border-t border-[#1F1F1F] first:border-t-0"
    >
      <RowBody task={task} density={density} active={active}>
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
                <RowBody task={s} indent density={density} />
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </motion.li>
  );
}

const ROW_PADDING: Record<TasksDensity, string> = {
  compact: 'py-1.5',
  comfortable: 'py-3',
  spacious: 'py-4',
};

function RowBody({
  task,
  indent = false,
  density = 'comfortable',
  active = false,
  children,
}: {
  task: Task;
  indent?: boolean;
  density?: TasksDensity;
  active?: boolean;
  children?: React.ReactNode;
}) {
  const compact = density === 'compact';
  const closed = isClosed(task);
  // Status worth calling out; open/done already show in the checkbox.
  const showStatus =
    task.status === 'in_progress' || task.status === 'blocked' || task.status === 'cancelled';
  const showPriority = task.priority === 'high' || task.priority === 'urgent';
  const selected = useIsTaskSelected(task.id);

  return (
    <div
      className={cn(
        'group flex gap-3.5 pr-3 transition-colors duration-160 hover:bg-white/[0.02] sm:pr-4',
        selected && 'bg-lilac-tint/40 hover:bg-lilac-tint/50',
        active && !selected && 'bg-raised hover:bg-raised',
        compact ? 'items-center' : 'items-start',
        ROW_PADDING[density],
        indent ? 'pl-14' : 'pl-5',
      )}
    >
      <TaskSelectCheckbox task={task} className={compact ? '' : 'mt-0.5'} />
      <TaskCheckbox
        task={task}
        size={indent || compact ? 'sm' : 'md'}
        className={compact ? '' : 'mt-px'}
      />
      <div className={cn('min-w-0 flex-1', compact && 'flex items-center gap-2')}>
        <Link
          href={`/tasks/${task.id}`}
          className={cn(
            'text-[15px] leading-snug hover:underline hover:underline-offset-4',
            (indent || compact) && 'text-sm',
            compact && 'min-w-0 truncate',
            closed && 'text-ink-faint line-through',
          )}
        >
          {task.title}
        </Link>
        {task.description && !compact && (
          <p
            className={cn(
              'mt-0.5 text-[13px] text-ink-muted',
              density === 'spacious' ? 'line-clamp-2' : 'line-clamp-1',
            )}
          >
            {task.description}
          </p>
        )}
        {/* empty:hidden drops the row when there is nothing to show. */}
        <div
          className={cn(
            'flex flex-wrap items-center gap-1.5 empty:hidden',
            compact ? 'shrink-0 flex-nowrap' : 'mt-1.5',
          )}
        >
          <BlockedLock count={task.blockedByCount} className="px-0.5" />
          {showStatus && <StatusChip status={task.status} />}
          {showPriority && <PriorityChip priority={task.priority} />}
          {!compact && <TagChips tags={task.tags} />}
          {children}
        </div>
      </div>
      {!closed && <DuePill task={task} className={compact ? '' : 'mt-px'} />}
      <TaskActionsMenu
        task={task}
        className="opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100 sm:aria-expanded:opacity-100"
      />
    </div>
  );
}
