'use client';

import { browseDrive, getBrowseDriveQueryKey } from '@pm/api-client';
import type { DriveBrowseFile } from '@pm/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Loader2, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/api-error';
import { cn } from '@/lib/utils';

import { fileMeta } from './drive-files';
import { FileTile } from './file-tile';

interface Crumb {
  id: string;
  name: string;
}
const ROOT: Crumb = { id: 'root', name: 'My Drive' };

/** Wait this long after typing before searching Drive. */
const SEARCH_DEBOUNCE_MS = 300;

/**
 * Pick a Drive file: browse My Drive folder by folder (the path is kept
 * here, not on the server), or search every file by name. Files already
 * attached are shown but can't be picked again. Opens at My Drive each time.
 */
export function DriveFilePickerDialog({
  open,
  onOpenChange,
  onPick,
  attachedIds,
  startWithSearch = false,
  pickingId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (file: DriveBrowseFile) => void;
  /** Drive ids already attached here. */
  attachedIds: ReadonlySet<string>;
  /** Open with the search box focused ("Search Drive"). */
  startWithSearch?: boolean;
  /** The file being attached right now, if any. */
  pickingId?: string | null;
}) {
  const [path, setPath] = useState<Crumb[]>([ROOT]);
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const folder = path.at(-1) ?? ROOT;

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(typed.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(t);
    };
  }, [typed]);

  const params = search ? { search } : { folderId: folder.id };
  const listing = useInfiniteQuery({
    queryKey: [...getBrowseDriveQueryKey(params), 'pages'],
    queryFn: ({ pageParam, signal }) =>
      browseDrive({ ...params, ...(pageParam ? { pageToken: pageParam } : {}) }, { signal }),
    initialPageParam: '',
    getNextPageParam: (last) => last.nextPageToken ?? undefined,
    enabled: open,
    // Browsing goes in and out of folders; 30s saves refetching each one.
    staleTime: 30_000,
  });
  const files = listing.data?.pages.flatMap((p) => p.files) ?? [];

  function onOpenChangeAndReset(next: boolean) {
    if (!next) {
      setPath([ROOT]);
      setTyped('');
      setSearch('');
    }
    onOpenChange(next);
  }

  function enter(f: DriveBrowseFile) {
    setPath((p) => [...p, { id: f.id, name: f.name }]);
    setTyped('');
    setSearch('');
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChangeAndReset}>
      <DialogContent className="gap-4 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Attach a file from Drive</DialogTitle>
          <DialogDescription>The file stays in Drive; Raoly keeps a link to it.</DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint"
            strokeWidth={1.6}
            aria-hidden
          />
          <Input
            autoFocus={startWithSearch}
            value={typed}
            onChange={(e) => {
              setTyped(e.target.value);
            }}
            placeholder="Search all of Drive by name…"
            aria-label="Search Drive by file name"
            maxLength={200}
            className="px-9"
          />
          {typed && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setTyped('');
                setSearch('');
              }}
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-ink-faint hover:text-ink"
            >
              <X className="size-4" strokeWidth={1.6} aria-hidden />
            </button>
          )}
        </div>

        <nav aria-label="Folder" className="flex min-h-8 items-center gap-1 text-[13px]">
          {search ? (
            <span className="text-ink-muted">Results for “{search}” across your Drive</span>
          ) : (
            <>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Up a folder"
                disabled={path.length <= 1}
                onClick={() => {
                  setPath((p) => p.slice(0, -1));
                }}
              >
                <ChevronLeft strokeWidth={1.6} aria-hidden />
              </Button>
              <ol className="flex min-w-0 flex-wrap items-center gap-1">
                {path.map((c, i) => (
                  <li key={c.id} className="flex items-center gap-1">
                    {i > 0 && (
                      <ChevronRight
                        className="size-3.5 text-ink-faint"
                        strokeWidth={1.6}
                        aria-hidden
                      />
                    )}
                    <button
                      type="button"
                      aria-current={i === path.length - 1 ? 'location' : undefined}
                      onClick={() => {
                        setPath((p) => p.slice(0, i + 1));
                      }}
                      className={cn(
                        'max-w-48 truncate rounded px-1.5 py-0.5 hover:bg-raised',
                        i === path.length - 1 ? 'text-ink' : 'text-ink-muted',
                      )}
                    >
                      {c.name}
                    </button>
                  </li>
                ))}
              </ol>
            </>
          )}
        </nav>

        <div className="-mx-1 max-h-[min(420px,55vh)] overflow-y-auto">
          {listing.isPending ? (
            <div className="flex flex-col gap-2 p-1">
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-14 w-full rounded-[12px]" />
              ))}
            </div>
          ) : listing.isError ? (
            <p className="p-6 text-center text-sm text-coral">
              {getErrorMessage(listing.error)}{' '}
              <button type="button" className="underline" onClick={() => void listing.refetch()}>
                Retry
              </button>
            </p>
          ) : files.length === 0 ? (
            <p className="p-8 text-center text-sm text-ink-muted">
              {search ? 'No file names match.' : 'This folder is empty.'}
            </p>
          ) : (
            <ul className="flex flex-col gap-1 p-1">
              {files.map((f) => {
                const attached = attachedIds.has(f.id);
                const picking = pickingId === f.id;
                return (
                  <li key={f.id}>
                    <button
                      type="button"
                      disabled={attached || Boolean(pickingId)}
                      onClick={() => {
                        if (f.isFolder) enter(f);
                        else onPick(f);
                      }}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-[12px] px-3 py-2 text-left outline-none',
                        'transition-colors duration-160 ease-raoly hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring',
                        'disabled:cursor-not-allowed disabled:hover:bg-transparent',
                        attached && 'opacity-50',
                      )}
                    >
                      <FileTile mimeType={f.mimeType} name={f.name} className="size-9" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{f.name}</span>
                        <span className="block truncate text-xs text-ink-faint">{fileMeta(f)}</span>
                      </span>
                      {f.isFolder ? (
                        <ChevronRight
                          className="size-4 text-ink-faint"
                          strokeWidth={1.6}
                          aria-hidden
                        />
                      ) : picking ? (
                        <Loader2
                          className="size-4 animate-spin text-ink-muted"
                          aria-label="Attaching"
                        />
                      ) : attached ? (
                        <span className="text-xs text-ink-faint">Attached</span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {listing.hasNextPage && (
            <div className="flex justify-center p-2">
              <Button
                variant="ghost"
                size="sm"
                disabled={listing.isFetchingNextPage}
                onClick={() => void listing.fetchNextPage()}
              >
                {listing.isFetchingNextPage ? 'Loading…' : 'Show more'}
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
