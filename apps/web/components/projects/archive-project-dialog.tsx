'use client';

import { useArchiveProject, useRestoreProject } from '@pm/api-client';
import type { Project } from '@pm/shared';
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

import { useInvalidateProjects } from './use-invalidate-projects';

/**
 * Confirms archive, or restore when the project is already archived — the
 * same action in opposite directions. Not optimistic: it waits for the API,
 * then refetches.
 */
export function ArchiveOrRestoreDialog({
  project,
  open,
  onOpenChange,
}: {
  project: Project;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const archive = useArchiveProject();
  const restore = useRestoreProject();
  const invalidate = useInvalidateProjects();
  const isArchived = project.status === 'archived';
  const mutation = isArchived ? restore : archive;

  async function onConfirm() {
    try {
      await mutation.mutateAsync({ id: project.id });
      toast.success(isArchived ? 'Project restored' : 'Project archived');
      onOpenChange(false);
      await invalidate(project.id);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {isArchived ? 'Restore project?' : 'Archive project?'}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {isArchived
              ? `“${project.name}” moves back to your active projects.`
              : `“${project.name}” is hidden from your projects. You can restore it anytime from Archived.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel variant="ghost">Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant={isArchived ? 'default' : 'destructive'}
            disabled={mutation.isPending}
            onClick={(e) => {
              // Keep the dialog open until the request settles.
              e.preventDefault();
              void onConfirm();
            }}
          >
            {mutation.isPending ? 'Working…' : isArchived ? 'Restore' : 'Archive'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
