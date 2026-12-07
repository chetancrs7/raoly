'use client';

import { useListProjects } from '@pm/api-client';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { NativeSelect } from '@/components/ui/native-select';

/**
 * Where to move the selected tasks. Subtasks go with their parent, and
 * dependencies on tasks that stay behind are removed: a task can only wait
 * for tasks in its own project.
 */
export function BulkMoveDialog({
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
  onConfirm: (projectId: string) => void;
}) {
  const projects = useListProjects({ pageSize: 100 }, { query: { enabled: open } });
  const [projectId, setProjectId] = useState('');

  useEffect(() => {
    if (open) setProjectId('');
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            Move {count} {count === 1 ? 'task' : 'tasks'}
          </DialogTitle>
          <DialogDescription>
            Subtasks and tracked time move with them. Dependencies on tasks in other projects are
            removed, since a task can only wait for tasks in its own project.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (projectId) onConfirm(projectId);
          }}
        >
          <Field>
            <FieldLabel htmlFor="bulk-move-project">Move to</FieldLabel>
            <NativeSelect
              id="bulk-move-project"
              value={projectId}
              onChange={(e) => {
                setProjectId(e.target.value);
              }}
            >
              <option value="" disabled>
                {projects.isPending ? 'Loading…' : 'Pick a project'}
              </option>
              {projects.data?.items.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </NativeSelect>
            <FieldDescription>A subtask picked on its own stays with its parent.</FieldDescription>
          </Field>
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
            <Button type="submit" disabled={!projectId || pending}>
              {pending ? 'Moving…' : 'Move'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
