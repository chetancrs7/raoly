'use client';

import { useCreateSavedView, useDeleteSavedView, useUpdateSavedView } from '@pm/api-client';
import type { SavedView } from '@pm/shared';
import { Pin, Trash2, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getErrorMessage } from '@/lib/api-error';
import { useInvalidateSavedViews, useViewSummary } from '@/lib/saved-views';
import { cn } from '@/lib/utils';

/**
 * Pin, unpin and delete a page's views. Deleting doesn't ask first (a view is
 * a preference, not data). A deleted view stays in the list, muted, with
 * Undo (which saves it again) until the dialog closes; a toast's Undo would
 * sit under the dialog's overlay and couldn't be clicked.
 */
export function ManageViewsDialog({
  open,
  onOpenChange,
  views,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  views: SavedView[];
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Manage views</DialogTitle>
          <DialogDescription>
            Pinned views sit in the rail, one click from any page.
          </DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so "recently deleted" starts empty each time. */}
        {open && <ViewList views={views} />}
      </DialogContent>
    </Dialog>
  );
}

function ViewList({ views }: { views: SavedView[] }) {
  const update = useUpdateSavedView();
  const remove = useDeleteSavedView();
  const recreate = useCreateSavedView();
  const invalidate = useInvalidateSavedViews();
  const summarize = useViewSummary();
  const [deleted, setDeleted] = useState<SavedView[]>([]);

  async function togglePin(view: SavedView) {
    try {
      await update.mutateAsync({ id: view.id, data: { pinned: !view.pinned } });
      toast.success(view.pinned ? `Unpinned “${view.name}”` : `Pinned “${view.name}” to the rail`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      await invalidate();
    }
  }

  async function deleteView(view: SavedView) {
    try {
      await remove.mutateAsync({ id: view.id });
      setDeleted((d) => [...d, view]);
      toast.success(`Deleted “${view.name}”`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      await invalidate();
    }
  }

  async function undo(view: SavedView) {
    try {
      const { route, name, query, pinned } = view;
      await recreate.mutateAsync({ data: { route, name, query, pinned } });
      setDeleted((d) => d.filter((v) => v.id !== view.id));
      toast.success(`Restored “${view.name}”`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      await invalidate();
    }
  }

  const live = new Set(views.map((v) => v.id));
  const rows = [
    ...views.map((v) => ({ view: v, gone: false })),
    ...deleted.filter((v) => !live.has(v.id)).map((v) => ({ view: v, gone: true })),
  ].sort((a, b) => a.view.position - b.view.position);

  if (rows.length === 0) {
    return <p className="py-6 text-center text-sm text-ink-muted">No saved views yet.</p>;
  }

  return (
    <ul className="-mx-1 flex max-h-[400px] flex-col gap-1 overflow-y-auto px-1">
      {rows.map(({ view: v, gone }) => (
        <li
          key={v.id}
          className={cn(
            'flex min-h-14 items-center gap-2 rounded-inner border px-2 py-1.5',
            gone ? 'border-dashed border-border-strong' : 'border-border bg-raised',
          )}
        >
          {gone ? (
            <span className="flex size-9 shrink-0 items-center justify-center text-ink-faint">
              <Trash2 className="size-4" strokeWidth={1.6} aria-hidden />
            </span>
          ) : (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-pressed={v.pinned}
                  aria-label={v.pinned ? `Unpin ${v.name}` : `Pin ${v.name} to the rail`}
                  className={cn(v.pinned && 'text-ink')}
                  disabled={update.isPending}
                  onClick={() => void togglePin(v)}
                >
                  <Pin className={cn(v.pinned && 'fill-current')} strokeWidth={1.6} aria-hidden />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{v.pinned ? 'Unpin' : 'Pin to the rail'}</TooltipContent>
            </Tooltip>
          )}
          <div className="min-w-0 flex-1">
            <p className={cn('truncate text-sm', gone && 'text-ink-faint line-through')}>
              {v.name}
            </p>
            <p className="truncate text-xs text-ink-faint">
              {gone ? 'Deleted' : summarize(v.query)}
            </p>
          </div>
          {gone ? (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Undo deleting ${v.name}`}
              disabled={recreate.isPending}
              onClick={() => void undo(v)}
            >
              <Undo2 className="size-4" strokeWidth={1.6} aria-hidden /> Undo
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Delete ${v.name}`}
              className="hover:text-coral"
              disabled={remove.isPending}
              onClick={() => void deleteView(v)}
            >
              <Trash2 strokeWidth={1.6} aria-hidden />
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
