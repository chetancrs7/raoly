'use client';

import { useBulkUpdateTasks } from '@pm/api-client';
import {
  type BulkTaskInput,
  type BulkTaskOp,
  type BulkTaskResult,
  TASK_PRIORITIES,
  type TaskPriority,
} from '@pm/shared';
import { type QueryKey, useQueryClient } from '@tanstack/react-query';
import { Check, Ellipsis, FolderInput, Tag, Trash2, Undo2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { toast } from 'sonner';

import { useCurrentTimer } from '@/components/timer/use-timer';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { returnFocusWhenSettled } from '@/lib/a11y/focus-return';
import { getErrorMessage } from '@/lib/api-error';
import { PRIORITY_LABEL } from '@/lib/tasks';

import { BulkDeleteDialog } from './bulk-delete-dialog';
import { BulkMoveDialog } from './bulk-move-dialog';
import { BulkTagDialog } from './bulk-tag-dialog';

const DONE_LABEL: Record<BulkTaskOp, string> = {
  complete: 'completed',
  reopen: 'reopened',
  delete: 'deleted',
  move: 'moved',
  'set-priority': 'updated',
  'add-tags': 'tagged',
};

// What a bulk change can touch: tasks, their time entries (move, delete),
// project counts and the running timer's task.
const AFFECTED = ['/tasks', '/time-entries', '/projects', '/timer', '/analytics'];
const isAffected = (key: QueryKey) =>
  typeof key[0] === 'string' && AFFECTED.some((p) => (key[0] as string).startsWith(p));

/**
 * The floating bar while tasks are selected: Complete, Reopen, More (move,
 * tags, priority) and Delete, then ✕ to leave selection mode. Each action
 * is one request; the toast reports how many worked and how many didn't.
 * Sits where the running-timer pill is, or just above it while one runs.
 */
export function BulkActionBar({
  selectedIds,
  onDone,
  onCleared,
}: {
  selectedIds: string[];
  /** After an action, and on ✕: leave selection mode. */
  onDone: () => void;
  /** Some tasks failed: keep selection mode but start over. */
  onCleared: () => void;
}) {
  const qc = useQueryClient();
  const bulk = useBulkUpdateTasks();
  const timer = useCurrentTimer();
  const [dialog, setDialog] = useState<'move' | 'tags' | 'delete' | null>(null);
  const count = selectedIds.length;
  const busy = bulk.isPending;

  // Leaving selection mode removes the bar, and the button that had focus
  // with it: once it's gone, focus goes to the first task in the list.
  function leave() {
    onDone();
    returnFocusWhenSettled(
      () => document.querySelector('[data-bulk-bar]') === null,
      ['[data-task-id] a', '#main-content'],
    );
  }

  async function run(input: BulkTaskInput) {
    try {
      const result = await bulk.mutateAsync({ data: input });
      setDialog(null);
      toastFor(result);
      if (result.failed.length > 0) onCleared();
      else leave();
      await qc.invalidateQueries({ predicate: (q) => isAffected(q.queryKey) });
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  const ids = selectedIds;
  const label = (n: number) => `${String(n)} ${n === 1 ? 'task' : 'tasks'}`;

  return (
    <>
      <AnimatePresence>
        {count > 0 && (
          <motion.div
            data-bulk-bar
            role="toolbar"
            aria-label={`Actions for ${label(count)}`}
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={{ type: 'spring', duration: 0.24, bounce: 0.15 }}
            className={
              'fixed left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-0.5 rounded-full border border-border-strong bg-raised py-1.5 pr-1.5 pl-4 shadow-2xl sm:gap-1 ' +
              (timer.data?.running ? 'bottom-[5.25rem]' : 'bottom-5')
            }
          >
            <span className="mr-1 text-[13px] font-medium whitespace-nowrap tabular-nums sm:mr-2">
              {count} selected
            </span>
            <span aria-hidden className="mx-0.5 h-5 w-px bg-border-strong" />
            <BarButton
              icon={<Check strokeWidth={1.8} />}
              label="Complete"
              disabled={busy}
              onClick={() => void run({ op: 'complete', ids })}
            />
            <BarButton
              icon={<Undo2 strokeWidth={1.8} />}
              label="Reopen"
              disabled={busy}
              onClick={() => void run({ op: 'reopen', ids })}
            />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  aria-label="More actions"
                  className="rounded-full max-sm:size-11 max-sm:px-0"
                >
                  <Ellipsis strokeWidth={1.8} aria-hidden />
                  <span className="max-sm:sr-only">More</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="center" side="top" sideOffset={10} className="w-52">
                <DropdownMenuItem
                  onSelect={() => {
                    setDialog('move');
                  }}
                >
                  <FolderInput strokeWidth={1.6} aria-hidden /> Move to project…
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    setDialog('tags');
                  }}
                >
                  <Tag strokeWidth={1.6} aria-hidden /> Add tags…
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Set priority</DropdownMenuLabel>
                {[...TASK_PRIORITIES].reverse().map((p: TaskPriority) => (
                  <DropdownMenuItem
                    key={p}
                    onSelect={() => void run({ op: 'set-priority', ids, priority: p })}
                  >
                    {PRIORITY_LABEL[p]}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <BarButton
              icon={<Trash2 strokeWidth={1.8} />}
              label="Delete"
              disabled={busy}
              className="text-coral hover:bg-coral-tint hover:text-coral"
              onClick={() => {
                setDialog('delete');
              }}
            />
            <span aria-hidden className="mx-0.5 h-5 w-px bg-border-strong" />
            <Button
              size="icon-sm"
              variant="ghost"
              onClick={leave}
              aria-label="Cancel selection"
              className="rounded-full max-sm:size-11"
            >
              <X strokeWidth={1.8} aria-hidden />
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      <BulkMoveDialog
        open={dialog === 'move'}
        onOpenChange={(open) => {
          setDialog(open ? 'move' : null);
        }}
        count={count}
        pending={busy}
        onConfirm={(projectId) => void run({ op: 'move', ids, projectId })}
      />
      <BulkTagDialog
        open={dialog === 'tags'}
        onOpenChange={(open) => {
          setDialog(open ? 'tags' : null);
        }}
        count={count}
        pending={busy}
        onConfirm={(tags) => void run({ op: 'add-tags', ids, tags })}
      />
      <BulkDeleteDialog
        open={dialog === 'delete'}
        onOpenChange={(open) => {
          setDialog(open ? 'delete' : null);
        }}
        count={count}
        pending={busy}
        onConfirm={() => void run({ op: 'delete', ids })}
      />
    </>
  );
}

/** Icon + label; on phones the label is for screen readers only, so the bar fits. */
function BarButton({
  icon,
  label,
  className,
  ...props
}: {
  icon: React.ReactNode;
  label: string;
} & Omit<React.ComponentProps<typeof Button>, 'children'>) {
  return (
    <Button
      size="sm"
      variant="ghost"
      className={'rounded-full max-sm:size-11 max-sm:px-0 ' + (className ?? '')}
      {...props}
    >
      <span aria-hidden className="contents">
        {icon}
      </span>
      <span className="max-sm:sr-only">{label}</span>
    </Button>
  );
}

function toastFor(r: BulkTaskResult) {
  const ok = r.succeeded.length;
  const bad = r.failed.length;
  const done = DONE_LABEL[r.op];
  if (bad === 0) {
    toast.success(`${String(ok)} ${ok === 1 ? 'task' : 'tasks'} ${done}`);
    return;
  }
  // The reasons, once each: "Task not found or not yours", "…at most 20 tags".
  const reasons = [...new Set(r.failed.map((f) => f.message))].join(' · ');
  toast.warning(`${String(ok)} ${done} · ${String(bad)} failed`, { description: reasons });
}
