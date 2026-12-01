'use client';

import type { Task } from '@pm/shared';
import { MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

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

/** "⋯" with Edit, Add subtask (top-level tasks only) and Delete, plus their dialogs. */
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
          {canHaveSubtasks && (
            <DropdownMenuItem
              onSelect={() => {
                setSubtaskOpen(true);
              }}
            >
              <Plus strokeWidth={1.6} aria-hidden /> Add subtask
            </DropdownMenuItem>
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
