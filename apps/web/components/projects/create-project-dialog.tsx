'use client';

import { useCreateProject } from '@pm/api-client';
import { Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type ReactNode, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { getErrorMessage } from '@/lib/api-error';

import { DEFAULT_PROJECT_COLOR } from './project-dot';
import {
  budgetHoursToMinutes,
  ProjectFormFields,
  type ProjectFormInput,
  type ProjectFormValues,
  useProjectForm,
} from './project-form';
import { useInvalidateProjects } from './use-invalidate-projects';

const EMPTY: ProjectFormInput = {
  name: '',
  description: '',
  color: DEFAULT_PROJECT_COLOR,
  budgetHours: '',
};

/** "New project" dialog. Pass a custom trigger as children, or get the default button. */
export function CreateProjectDialog({ children }: { children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const create = useCreateProject();
  const invalidate = useInvalidateProjects();
  const form = useProjectForm(EMPTY);

  async function onSubmit(values: ProjectFormValues) {
    try {
      const project = await create.mutateAsync({
        data: {
          name: values.name,
          description: values.description || undefined,
          color: values.color,
          budgetMinutes: budgetHoursToMinutes(values.budgetHours),
        },
      });
      toast.success('Project created', {
        action: {
          label: 'Open',
          onClick: () => {
            router.push(`/projects/${project.id}`);
          },
        },
      });
      setOpen(false);
      form.reset(EMPTY);
      await invalidate();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) form.reset(EMPTY);
      }}
    >
      <DialogTrigger asChild>
        {children ?? (
          <Button>
            <Plus strokeWidth={1.8} aria-hidden /> New project
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New project</DialogTitle>
          <DialogDescription>Create a project to organise tasks and time.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          onSubmit={(e) => void form.handleSubmit(onSubmit)(e)}
          className="flex flex-col gap-6"
        >
          <ProjectFormFields form={form} idPrefix="create-project" />
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? 'Creating…' : 'Create project'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
