'use client';

import { useId } from 'react';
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
import { Field, FieldLabel } from '@/components/ui/field';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';

import { BillableToggle } from './billable-toggle';
import { TaskSelect } from './task-select';
import { useStartTimerForm } from './use-start-timer-form';

/**
 * Start a timer from anywhere but /time (whose idle card has the same
 * fields): project, description, billable and an optional task.
 */
export function TimerStartDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const ids = { project: useId(), description: useId(), billable: useId(), task: useId() };
  const form = useStartTimerForm();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Start timer</DialogTitle>
          <DialogDescription>
            One active timer at a time · saved as an entry when you stop.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void form.start().then((started) => {
              if (!started) return;
              toast.success('Timer started');
              onOpenChange(false);
            });
          }}
          className="flex flex-col gap-5"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor={ids.project}>Project</FieldLabel>
              <NativeSelect
                id={ids.project}
                value={form.projectId}
                onChange={(e) => {
                  form.setProjectId(e.target.value);
                }}
                disabled={form.projectsPending}
              >
                {form.projects.length === 0 && (
                  <option value="">{form.projectsPending ? 'Loading…' : 'No projects yet'}</option>
                )}
                {form.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor={ids.task}>
                Task <span className="font-normal text-ink-faint">(optional)</span>
              </FieldLabel>
              <TaskSelect
                id={ids.task}
                projectId={form.projectId}
                value={form.taskId}
                onChange={form.setTaskId}
                className="min-w-0"
              />
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor={ids.description}>Describe the work</FieldLabel>
            <Textarea
              id={ids.description}
              rows={2}
              maxLength={2000}
              value={form.description}
              placeholder="What are you working on?"
              onChange={(e) => {
                form.setDescription(e.target.value);
              }}
            />
          </Field>
          <div className="text-[13px]">
            <BillableToggle
              id={ids.billable}
              checked={form.isBillable}
              onChange={form.setIsBillable}
            />
          </div>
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
            <Button type="submit" disabled={form.pending || !form.projectId}>
              {form.pending ? 'Starting…' : 'Start timer'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
