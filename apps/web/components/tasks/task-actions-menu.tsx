'use client';

import type { Task } from '@pm/shared';
import {
  CalendarPlus,
  CalendarX,
  MoreHorizontal,
  Pencil,
  Plus,
  Target,
  Trash2,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { BlockTimeDialog } from '@/components/calendar/block-time-dialog';
import { useUnblockTime } from '@/components/calendar/use-time-blocks';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

import { DeleteTaskDialog } from './delete-task-dialog';
import { TaskDialog } from './task-dialog';

/**
 * "⋯" with Edit, Focus (open tasks: /focus for this task), Add subtask
 * (top-level tasks only), Block time / Remove time block, and Delete, plus
 * their dialogs.
 */
export function TaskActionsMenu({
  task,
  className,
  onDeleted,
}: {
  task: Task;
  className?: string;
  onDeleted?: () => void;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [subtaskOpen, setSubtaskOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const unblock = useUnblockTime();
  const router = useRouter();
  const closed = task.status === 'done' || task.status === 'cancelled';
  const canHaveSubtasks = task.parentTaskId === null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Actions for “${task.title}”`}
            className={cn('relative z-10', className)}
          >
            <MoreHorizontal strokeWidth={1.6} aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem
            onSelect={() => {
              setEditOpen(true);
            }}
          >
            <Pencil strokeWidth={1.6} aria-hidden /> Edit
          </DropdownMenuItem>
          {!closed && (
            <DropdownMenuItem
              onSelect={() => {
                router.push(`/focus?taskId=${task.id}`);
              }}
            >
              <Target strokeWidth={1.6} aria-hidden /> Focus
            </DropdownMenuItem>
          )}
          {canHaveSubtasks && (
            <DropdownMenuItem
              onSelect={() => {
                setSubtaskOpen(true);
              }}
            >
              <Plus strokeWidth={1.6} aria-hidden /> Add subtask
            </DropdownMenuItem>
          )}
          {task.googleCalendarEventId ? (
            <DropdownMenuItem
              onSelect={() => {
                void unblock.run(task.id);
              }}
            >
              <CalendarX strokeWidth={1.6} aria-hidden /> Remove time block
            </DropdownMenuItem>
          ) : (
            !closed && (
              <DropdownMenuItem
                onSelect={() => {
                  setBlockOpen(true);
                }}
              >
                <CalendarPlus strokeWidth={1.6} aria-hidden /> Block time
              </DropdownMenuItem>
            )
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => {
              setDeleteOpen(true);
            }}
          >
            <Trash2 strokeWidth={1.6} aria-hidden /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <TaskDialog open={editOpen} onOpenChange={setEditOpen} task={task} />
      <BlockTimeDialog open={blockOpen} onOpenChange={setBlockOpen} task={task} />
      {canHaveSubtasks && (
        <TaskDialog
          open={subtaskOpen}
          onOpenChange={setSubtaskOpen}
          defaultProjectId={task.projectId}
          defaultParentTaskId={task.id}
        />
      )}
      <DeleteTaskDialog
        task={task}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onDeleted={onDeleted}
      />
    </>
  );
}
