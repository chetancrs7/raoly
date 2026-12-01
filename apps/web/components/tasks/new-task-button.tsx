'use client';

import { Plus } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';

import { TaskDialog } from './task-dialog';

/** Opens the full "New task" dialog (every field); the bar below is the quick path. */
export function NewTaskButton() {
  const [open, setOpen] = useState(false);
  const projectId = useSearchParams().get('projectId') ?? undefined;
  return (
    <>
      <Button
        onClick={() => {
          setOpen(true);
        }}
      >
        <Plus strokeWidth={1.8} aria-hidden /> New task
      </Button>
      <TaskDialog open={open} onOpenChange={setOpen} defaultProjectId={projectId} />
    </>
  );
}
