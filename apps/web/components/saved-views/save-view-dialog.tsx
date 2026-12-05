'use client';

import { ApiClientError, useCreateSavedView } from '@pm/api-client';
import { SAVED_VIEW_NAME_MAX, type SavedView, type SavedViewRoute, zApiError } from '@pm/shared';
import { useId, useState } from 'react';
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
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { getErrorMessage } from '@/lib/api-error';
import { useInvalidateSavedViews, useViewSummary } from '@/lib/saved-views';

/**
 * Name the page's current filters. Shows what will be saved before it is,
 * and whether the same filters are saved already. A taken name is shown on
 * the field (409) and the dialog stays open.
 */
export function SaveViewDialog({
  open,
  onOpenChange,
  route,
  query,
  sameAs,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  route: SavedViewRoute;
  query: Record<string, string>;
  /** A view already holding exactly these filters, if any. */
  sameAs: SavedView | null;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        {/* Mounted only while open, so every opening starts blank. */}
        {open && (
          <SaveViewForm
            route={route}
            query={query}
            sameAs={sameAs}
            onDone={() => {
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function SaveViewForm({
  route,
  query,
  sameAs,
  onDone,
}: {
  route: SavedViewRoute;
  query: Record<string, string>;
  sameAs: SavedView | null;
  onDone: () => void;
}) {
  const ids = { name: useId(), pin: useId() };
  const [name, setName] = useState('');
  const [pinned, setPinned] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const create = useCreateSavedView();
  const invalidate = useInvalidateSavedViews();
  const summarize = useViewSummary();
  const trimmed = name.trim();

  async function submit() {
    if (!trimmed || create.isPending) return;
    try {
      await create.mutateAsync({ data: { route, name: trimmed, query, pinned } });
      toast.success(`Saved “${trimmed}”`, {
        description: pinned ? 'Pinned to the rail.' : undefined,
      });
      onDone();
    } catch (err) {
      const taken = nameTaken(err);
      if (taken) setNameError(taken);
      else toast.error(getErrorMessage(err));
    } finally {
      await invalidate();
    }
  }

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <DialogHeader>
        <DialogTitle>Save view</DialogTitle>
        <DialogDescription>Name these filters to come back to them in one click.</DialogDescription>
      </DialogHeader>

      <Field data-invalid={Boolean(nameError)}>
        <FieldLabel htmlFor={ids.name}>Name</FieldLabel>
        <Input
          id={ids.name}
          value={name}
          autoFocus
          maxLength={SAVED_VIEW_NAME_MAX}
          placeholder="e.g. Urgent this week"
          aria-invalid={Boolean(nameError)}
          onChange={(e) => {
            setName(e.target.value);
            setNameError(null);
          }}
        />
        {nameError && <FieldError>{nameError}</FieldError>}
      </Field>

      <div className="rounded-inner border border-border bg-canvas px-3.5 py-3 text-[13px]">
        <span className="text-ink-muted">Filters · </span>
        {summarize(query)}
        {sameAs && <p className="mt-1 text-xs text-ink-faint">Already saved as “{sameAs.name}”.</p>}
      </div>

      <div className="flex items-center gap-3">
        <label htmlFor={ids.pin} className="flex-1 cursor-pointer">
          <span className="block text-sm">Pin to the rail</span>
          <span className="block text-xs text-ink-faint">One click away from any page</span>
        </label>
        <Switch id={ids.pin} checked={pinned} onCheckedChange={setPinned} />
      </div>

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={!trimmed || create.isPending}>
          {create.isPending ? 'Saving…' : 'Save view'}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** The 409's message when the page already has a view with this name. */
function nameTaken(err: unknown): string | null {
  if (!(err instanceof ApiClientError) || err.status !== 409) return null;
  const parsed = zApiError.safeParse(err.body);
  return parsed.success ? parsed.data.error.message : 'That name is already used';
}
