'use client';

import { useDeleteTimeEntry } from '@pm/api-client';
import type { TimeEntry } from '@pm/shared';
import { toast } from 'sonner';

import { useInvalidateTime } from '@/components/timer/use-timer';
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
import { formatDuration, formatRange } from '@/lib/time-format';

export function DeleteTimeEntryDialog({
  entry,
  open,
  onOpenChange,
}: {
  entry: TimeEntry;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const del = useDeleteTimeEntry();
  const invalidate = useInvalidateTime();

  async function onConfirm() {
    try {
      await del.mutateAsync({ id: entry.id });
      toast.success('Entry deleted', { description: formatDuration(entry.durationMinutes) });
      onOpenChange(false);
      await invalidate();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this entry?</AlertDialogTitle>
          <AlertDialogDescription>
            {formatRange(entry.startedAt, entry.endedAt)} · {formatDuration(entry.durationMinutes)}{' '}
            is removed from your totals. The deletion is recorded in the audit log.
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
