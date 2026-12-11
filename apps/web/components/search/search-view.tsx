'use client';

import {
  getGetDriveRagStatusQueryKey,
  useGetDriveRagStatus,
  useReindexDriveFile,
  useSearchDriveRag,
} from '@pm/api-client';
import type { RagFailedFile, RagSearchChunk, RagStatus } from '@pm/shared';
import { useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow, parseISO } from 'date-fns';
import { ArrowUpRight, Loader2, RotateCw, Search } from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { FileTile } from '@/components/drive/file-tile';
import { itemVariants, listVariants } from '@/components/motion/stagger';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/api-error';

const LIMIT = 8;
const MIN_SCORE = 0.5;

/**
 * Semantic search over attached Drive files. The query lives in the URL
 * (`?q=`), so a search can be linked, reloaded or gone back to. While files
 * are still being read, the status line refreshes itself.
 */
export function SearchView() {
  const router = useRouter();
  const pathname = usePathname();
  const q = useSearchParams().get('q')?.trim() ?? '';
  const [draft, setDraft] = useState(q);
  const status = useGetDriveRagStatus({
    query: { refetchInterval: (query) => (query.state.data?.pendingFileCount ? 3000 : false) },
  });
  const search = useSearchDriveRag();
  const { mutate } = search;
  const enabled = status.data?.enabled;

  // Run the search in the URL (on load, submit, back/forward).
  useEffect(() => {
    setDraft(q);
    if (q && enabled) mutate({ data: { query: q, limit: LIMIT, minScore: MIN_SCORE } });
  }, [q, enabled, mutate]);

  function submit() {
    const next = draft.trim();
    if (!next) return;
    if (next === q) {
      mutate({ data: { query: next, limit: LIMIT, minScore: MIN_SCORE } });
      return;
    }
    router.push(`${pathname}?${new URLSearchParams({ q: next }).toString()}`);
  }

  if (status.isPending) return <Skeleton className="h-11 w-full rounded-[12px]" />;
  if (status.isError) {
    return (
      <p className="text-sm text-coral">
        Couldn’t load search: {getErrorMessage(status.error)}{' '}
        <button type="button" className="underline" onClick={() => void status.refetch()}>
          Try again
        </button>
      </p>
    );
  }
  if (!status.data.enabled) return <SearchOff />;

  const s = status.data;
  return (
    <div className="flex flex-col gap-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex gap-2"
        role="search"
      >
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint"
            strokeWidth={1.6}
            aria-hidden
          />
          <Input
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
            }}
            placeholder="e.g. how long do sessions last?"
            aria-label="Search your attached Drive files"
            maxLength={500}
            className="pl-9"
          />
        </div>
        <Button type="submit" className="h-11" disabled={!draft.trim() || search.isPending}>
          {search.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {search.isPending ? 'Searching…' : 'Search'}
        </Button>
      </form>

      <IndexStatusLine status={s} />

      {search.isError && <p className="text-sm text-coral">{getErrorMessage(search.error)}</p>}
      {search.isPending && (
        <div className="flex flex-col gap-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28 w-full rounded-card" />
          ))}
        </div>
      )}
      {search.data && (
        <Results chunks={search.data.chunks} took={search.data.took} query={search.data.query} />
      )}

      {s.failedFiles.length > 0 && <FailedFiles files={s.failedFiles} />}
    </div>
  );
}

function SearchOff() {
  return (
    <section className="rounded-card border border-border bg-surface p-6 text-sm leading-relaxed text-ink-soft">
      <h2 className="font-display text-base font-medium text-ink">Semantic search is off</h2>
      <p className="mt-1">
        Add <code className="rounded bg-raised px-1 py-0.5 text-[13px]">GEMINI_API_KEY</code> to{' '}
        <code className="rounded bg-raised px-1 py-0.5 text-[13px]">apps/api/.env</code> and restart
        the API. Files you’ve already attached are read then. Everything else works without it.
      </p>
    </section>
  );
}

/** "12 files indexed · 340 passages · last read 5 min ago", or how to get started. */
function IndexStatusLine({ status: s }: { status: RagStatus }) {
  if (s.indexedFileCount === 0 && s.pendingFileCount === 0) {
    return (
      <p className="text-sm text-ink-faint">
        Nothing to search yet. Attach Drive files to a{' '}
        <Link
          href="/projects"
          className="text-ink-muted underline decoration-current/40 underline-offset-4 hover:decoration-current"
        >
          project
        </Link>{' '}
        or{' '}
        <Link
          href="/tasks"
          className="text-ink-muted underline decoration-current/40 underline-offset-4 hover:decoration-current"
        >
          task
        </Link>{' '}
        and they’re read for search in the background.
      </p>
    );
  }
  const parts = [
    `${String(s.indexedFileCount)} ${s.indexedFileCount === 1 ? 'file' : 'files'} indexed`,
    `${String(s.totalChunkCount)} ${s.totalChunkCount === 1 ? 'passage' : 'passages'}`,
  ];
  if (s.lastIndexedAt) {
    parts.push(`last read ${formatDistanceToNow(parseISO(s.lastIndexedAt), { addSuffix: true })}`);
  }
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-xs text-ink-faint" aria-live="polite">
      <span>{parts.join(' · ')}</span>
      {s.pendingFileCount > 0 && (
        <span className="inline-flex items-center gap-1 text-ink-muted">
          <Loader2 className="size-3 animate-spin" aria-hidden />
          Reading {s.pendingFileCount} {s.pendingFileCount === 1 ? 'file' : 'files'}…
        </span>
      )}
    </p>
  );
}

function Results({
  chunks,
  took,
  query,
}: {
  chunks: RagSearchChunk[];
  took: number;
  query: string;
}) {
  if (chunks.length === 0) {
    return (
      <p className="text-sm text-ink-faint">
        No passages close enough to “{query}”. Try other words, or describe what the text is about.
      </p>
    );
  }
  return (
    <section aria-label="Results" className="flex flex-col gap-2">
      <p className="text-xs text-ink-faint">
        {chunks.length} {chunks.length === 1 ? 'passage' : 'passages'} · {took} ms
      </p>
      <motion.ul
        key={query}
        initial="hidden"
        animate="visible"
        variants={listVariants}
        className="flex flex-col gap-2"
      >
        {chunks.map((c, i) => (
          <motion.li
            key={c.chunkId}
            custom={i}
            variants={itemVariants}
            className="flex flex-col gap-2.5 rounded-card border border-border bg-surface p-4"
          >
            <div className="flex items-center gap-3">
              <FileTile
                mimeType={c.mimeType}
                name={c.fileName}
                className="size-8 rounded-[8px] text-[9px]"
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm">{c.fileName}</div>
                <div className="text-xs text-ink-faint">Passage {c.chunkIndex + 1}</div>
              </div>
              <span
                className="shrink-0 rounded-full bg-mint-tint px-2 py-0.5 text-xs text-mint tabular-nums"
                title="How close in meaning (cosine similarity)"
              >
                {Math.round(c.score * 100)}% match
              </span>
              <a
                href={
                  c.webViewLink ??
                  `https://drive.google.com/file/d/${encodeURIComponent(c.driveFileId)}/view`
                }
                target="_blank"
                rel="noreferrer"
                className="inline-flex shrink-0 items-center gap-0.5 text-xs text-ink-muted underline-offset-4 hover:text-ink hover:underline"
              >
                Open in Drive
                <ArrowUpRight className="size-3" strokeWidth={1.6} aria-hidden />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </div>
            <p className="line-clamp-6 text-sm leading-relaxed whitespace-pre-wrap text-ink-soft">
              {c.content}
            </p>
          </motion.li>
        ))}
      </motion.ul>
    </section>
  );
}

/** Files that couldn't be read, why, and a way to try again. */
function FailedFiles({ files }: { files: RagFailedFile[] }) {
  return (
    <section className="flex flex-col gap-2 rounded-card border border-border bg-surface p-5">
      <h2 className="font-display text-base font-medium">
        Couldn’t read {files.length} {files.length === 1 ? 'file' : 'files'}
      </h2>
      <ul className="flex flex-col gap-2">
        {files.map((f) => (
          <FailedRow key={f.driveFileId} file={f} />
        ))}
      </ul>
    </section>
  );
}

function FailedRow({ file }: { file: RagFailedFile }) {
  const qc = useQueryClient();
  const reindex = useReindexDriveFile();

  async function retry() {
    try {
      await reindex.mutateAsync({ data: { driveFileId: file.driveFileId } });
      toast.success(`Reading “${file.name}” again`);
      await qc.invalidateQueries({ queryKey: getGetDriveRagStatusQueryKey() });
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  return (
    <li className="flex items-center gap-3 rounded-[14px] bg-raised px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm">{file.name}</div>
        <div className="line-clamp-2 text-xs text-coral">{file.error ?? 'Unknown error'}</div>
      </div>
      <Button
        variant="secondary"
        size="sm"
        disabled={reindex.isPending}
        onClick={() => void retry()}
      >
        {reindex.isPending ? (
          <Loader2 className="animate-spin" aria-hidden />
        ) : (
          <RotateCw strokeWidth={1.6} aria-hidden />
        )}
        Try again
      </Button>
    </li>
  );
}
