'use client';

import type { Task } from '@pm/shared';
import { Check } from 'lucide-react';

import { cn } from '@/lib/utils';

import { useToggleTaskDone } from './use-task-mutations';

/**
 * Google Tasks–style round checkbox (Tasks.html): an empty ring when open, a
 * mint disc with a tick when done. Toggling is optimistic.
 */
export function TaskCheckbox({
  task,
  size = 'md',
  className,
}: {
  task: Task;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const toggle = useToggleTaskDone();
  const done = task.status === 'done';

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={done ? `Mark “${task.title}” not complete` : `Mark “${task.title}” complete`}
      onClick={() => void toggle(task, !done)}
      className={cn(
        // A 44px hit area around the visible circle (touch target ≥ 44px).
        'relative flex shrink-0 items-center justify-center rounded-full outline-none',
        'before:absolute before:-inset-3 before:content-[""]',
        'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
        size === 'md' ? 'size-[22px]' : 'size-[18px]',
        done
          ? 'bg-mint text-canvas'
          : 'border-2 border-[#6A6964] transition-colors duration-160 ease-raoly hover:border-mint',
        className,
      )}
    >
      {done && (
        <Check aria-hidden strokeWidth={3} className={size === 'md' ? 'size-3.5' : 'size-3'} />
      )}
    </button>
  );
}
