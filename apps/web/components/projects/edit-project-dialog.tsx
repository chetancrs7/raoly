'use client';

import { useUpdateProject } from '@pm/api-client';
import type { Project } from '@pm/shared';
import { useEffect } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { getErrorMessage } from '@/lib/api-error';

import {
  budgetHoursToMinutes,
  ProjectFormFields,
  type ProjectFormInput,
  type ProjectFormValues,
  useProjectForm,
} from './project-form';
import { useInvalidateProjects } from './use-invalidate-projects';

function toFormValues(project: Project): ProjectFormInput {
  return {
    name: project.name,
    description: project.description ?? '',
    color: project.color ?? undefined,
    budgetHours: project.budgetMinutes == null ? '' : String(project.budgetMinutes / 60),
    // Archived projects are edited as-is; archive/restore has its own action.
    status: project.status === 'completed' ? 'completed' : 'active',
  };
}

export function EditProjectDialog({
  project,
  open,
  onOpenChange,
}: {
  project: Project;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const update = useUpdateProject();
  const invalidate = useInvalidateProjects();
  const form = useProjectForm(toFormValues(project));
  const { reset } = form;
  const isArchived = project.status === 'archived';

  // Each opening starts from the project's current values (it may have
  // changed since the dialog was last closed).
  useEffect(() => {
    if (open) reset(toFormValues(project));
  }, [open, project, reset]);

  async function onSubmit(values: ProjectFormValues) {
    try {
      await update.mutateAsync({
        id: project.id,
        data: {
          name: values.name,
          // '' clears the description; the contract has no null for it.
          description: values.description ?? '',
          color: values.color,
          // Blank keeps the current budget: the contract can't clear it yet.
          budgetMinutes: budgetHoursToMinutes(values.budgetHours),
          status: isArchived ? undefined : values.status,
        },
      });
      toast.success('Project updated');
      onOpenChange(false);
      await invalidate(project.id);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit project</DialogTitle>
          <DialogDescription>Changes apply everywhere this project appears.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          onSubmit={(e) => void form.handleSubmit(onSubmit)(e)}
          className="flex flex-col gap-6"
        >
          <ProjectFormFields
            form={form}
            idPrefix={`edit-project-${project.id}`}
            showStatus={!isArchived}
            budgetHint={
              project.budgetMinutes == null
                ? undefined
                : 'Leaving this blank keeps the current budget.'
            }
          />
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                onOpenChange(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={update.isPending}>
              {update.isPending ? 'Saving…' : 'Save changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
