'use client';

import { useDeleteTask } from '@pm/api-client';
import type { Task } from '@pm/shared';
import { toast } from 'sonner';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { getErrorMessage } from '@/lib/api-error';

import { useInvalidateTasks } from './use-task-mutations';

/** Permanent delete. Subtasks go with it (FK cascade); time entries are kept but unlinked. */
export function DeleteTaskDialog({
  task,
  open,
  onOpenChange,
  onDeleted,
}: {
  task: Task;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** e.g. leave the detail page of the deleted task. */
  onDeleted?: () => void;
}) {
  const del = useDeleteTask();
  const invalidate = useInvalidateTasks();

  async function onConfirm() {
    try {
      await del.mutateAsync({ id: task.id });
      toast.success('Task deleted', { description: task.title });
      onOpenChange(false);
      onDeleted?.();
      await invalidate();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete task?</AlertDialogTitle>
          <AlertDialogDescription>
            “{task.title}” and its subtasks are deleted permanently. Time tracked on it is kept but
            no longer linked to a task.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel variant="ghost">Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={del.isPending}
            onClick={(e) => {
              e.preventDefault(); // stay open until the request settles
              void onConfirm();
            }}
          >
            {del.isPending ? 'Deleting…' : 'Delete'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
