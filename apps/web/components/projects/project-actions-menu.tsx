'use client';

import type { Project } from '@pm/shared';
import { Archive, ArchiveRestore, MoreHorizontal, Pencil } from 'lucide-react';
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

import { ArchiveOrRestoreDialog } from './archive-project-dialog';
import { EditProjectDialog } from './edit-project-dialog';

/** "⋯" menu with Edit and Archive/Restore, plus the dialogs it opens. */
export function ProjectActionsMenu({
  project,
  className,
}: {
  project: Project;
  className?: string;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const isArchived = project.status === 'archived';

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="secondary"
            size="icon-sm"
            aria-label={`Actions for ${project.name}`}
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
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant={isArchived ? 'default' : 'destructive'}
            onSelect={() => {
              setArchiveOpen(true);
            }}
          >
            {isArchived ? (
              <>
                <ArchiveRestore strokeWidth={1.6} aria-hidden /> Restore
              </>
            ) : (
              <>
                <Archive strokeWidth={1.6} aria-hidden /> Archive
              </>
            )}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <EditProjectDialog project={project} open={editOpen} onOpenChange={setEditOpen} />
      <ArchiveOrRestoreDialog project={project} open={archiveOpen} onOpenChange={setArchiveOpen} />
    </>
  );
}
