'use client';

import { TriangleAlert } from 'lucide-react';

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

/**
 * The one bulk action that can't be taken back: the tasks and their
 * subtasks are gone; tracked time stays, unlinked.
 */
export function BulkDeleteDialog({
  open,
  onOpenChange,
  count,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  count: number;
  pending: boolean;
  onConfirm: () => void;
}) {
  const tasks = `${String(count)} ${count === 1 ? 'task' : 'tasks'}`;
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <TriangleAlert aria-hidden strokeWidth={1.8} className="size-5 text-coral" />
            Delete {tasks}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            <strong className="font-medium text-ink">This can’t be undone.</strong> Their subtasks
            are deleted too. Time tracked on them is kept but no longer linked to a task.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel variant="ghost">Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={pending}
            onClick={(e) => {
              e.preventDefault(); // stay open until the request settles
              onConfirm();
            }}
          >
            {pending ? 'Deleting…' : `Delete ${tasks}`}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
