'use client';

import { useGetProjectPullRequest } from '@pm/api-client';
import {
  PR_DETAIL_MAX_COMMITS,
  PR_DETAIL_MAX_FILES,
  type PrFile,
  type PrReview,
  type PullRequestDetail,
} from '@pm/shared';
import { format, formatDistanceToNow, parseISO } from 'date-fns';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileDiff,
  GitBranch,
  GitCommitHorizontal,
  MessageSquare,
} from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useState } from 'react';

import { PriorityChip, StatusChip } from '@/components/tasks/task-chips';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/api-error';
import { cn } from '@/lib/utils';

/** Which pull request is open: its repo link and number. */
export interface OpenPullRequest {
  linkId: string;
  number: number;
}

/** Files listed before "Show N more". */
const FILES_SHOWN = 10;

/**
 * A pull request in full, fetched from GitHub when opened (nothing cached
 * past 30 seconds): state, branches, labels, commits, files, each
 * reviewer's standing and your tasks that mention it. View-only; "Open on
 * GitHub" has everything else.
 */
export function PullRequestDetailDialog({
  projectId,
  pull,
  onClose,
}: {
  projectId: string;
  pull: OpenPullRequest | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={pull !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="flex max-h-[min(860px,calc(100dvh-2rem))] flex-col gap-0 p-0 sm:max-w-3xl">
        {pull && <DetailLoader projectId={projectId} pull={pull} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function DetailLoader({
  projectId,
  pull,
  onClose,
}: {
  projectId: string;
  pull: OpenPullRequest;
  onClose: () => void;
}) {
  const detail = useGetProjectPullRequest(projectId, pull.linkId, pull.number, {
    query: { staleTime: 30_000, retry: false },
  });

  if (detail.data) return <DetailBody detail={detail.data} onClose={onClose} />;
  return (
    <>
      <DialogHeader className="border-b border-divider p-6 pr-16">
        <DialogTitle>Pull request #{pull.number}</DialogTitle>
        <DialogDescription>
          {detail.isError ? 'Couldn’t load it from GitHub.' : 'Loading from GitHub…'}
        </DialogDescription>
      </DialogHeader>
      {detail.isError ? (
        <div role="alert" className="flex flex-col items-center gap-3 p-8 text-center">
          <p className="max-w-md text-sm text-ink-muted">{getErrorMessage(detail.error)}</p>
          <Button
            variant="secondary"
            size="sm"
            disabled={detail.isFetching}
            onClick={() => {
              void detail.refetch();
            }}
          >
            {detail.isFetching ? 'Retrying…' : 'Try again'}
          </Button>
        </div>
      ) : (
        <div aria-busy className="flex flex-col gap-4 p-6">
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      )}
    </>
  );
}

const STATE_CHIP = {
  open: { label: 'Open', variant: 'mint' },
  draft: { label: 'Draft', variant: 'outline' },
  merged: { label: 'Merged', variant: 'lilac' },
  closed: { label: 'Closed', variant: 'default' },
} as const;

function DetailBody({ detail, onClose }: { detail: PullRequestDetail; onClose: () => void }) {
  const state = detail.state === 'open' && detail.isDraft ? 'draft' : detail.state;
  const chip = STATE_CHIP[state];
  const commitTotal = detail.commitCount;

  return (
    <>
      <DialogHeader className="gap-3 border-b border-divider p-6 pr-16">
        <DialogTitle className="text-[22px]">
          {detail.title} <span className="text-ink-faint">#{detail.number}</span>
        </DialogTitle>
        <DialogDescription asChild>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-ink-muted">
            <Badge variant={chip.variant}>{chip.label}</Badge>
            {detail.authorLogin && (
              <span className="inline-flex items-center gap-1.5">
                <Avatar className="size-5">
                  <AvatarImage src={detail.authorAvatarUrl ?? undefined} alt="" />
                  <AvatarFallback className="text-[9px]">
                    {detail.authorLogin.slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                {detail.authorLogin}
              </span>
            )}
            <span className="inline-flex min-w-0 items-center gap-1 font-mono">
              <GitBranch className="size-3.5 shrink-0" strokeWidth={1.6} aria-hidden />
              <span className="truncate">{detail.headRef}</span>
              <span aria-label="into">→</span>
              <span className="truncate">{detail.baseRef}</span>
            </span>
            {detail.labels.map((l) => (
              <span
                key={l.name}
                className="inline-flex h-6 items-center rounded-full px-2.5 font-medium"
                style={{ backgroundColor: `#${l.color}26`, color: `#${l.color}` }}
              >
                {l.name}
              </span>
            ))}
          </div>
        </DialogDescription>
        <div>
          <Button variant="secondary" size="sm" asChild>
            <a href={detail.htmlUrl} target="_blank" rel="noopener noreferrer">
              Open on GitHub <ExternalLink strokeWidth={1.6} aria-hidden />
            </a>
          </Button>
        </div>
      </DialogHeader>

      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-6">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <GitCommitHorizontal className="size-3.5" strokeWidth={1.6} aria-hidden />
            {plural(commitTotal, 'commit')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <FileDiff className="size-3.5" strokeWidth={1.6} aria-hidden />
            {plural(detail.changedFiles, 'file')} changed
            <span className="text-mint">+{detail.additions.toLocaleString()}</span>
            <span className="text-coral">−{detail.deletions.toLocaleString()}</span>
          </span>
          <span>
            Opened {ago(detail.createdAt)}
            {detail.mergedAt
              ? ` · merged ${ago(detail.mergedAt)}`
              : detail.closedAt
                ? ` · closed ${ago(detail.closedAt)}`
                : ''}
          </span>
        </div>

        <ReviewSummary summary={detail.reviewSummary} />

        {detail.body && (
          <Section title="Description">
            <p className="text-[13px] leading-relaxed break-words whitespace-pre-wrap text-ink-soft">
              {detail.body}
            </p>
          </Section>
        )}

        <Section title="Commits" count={commitTotal}>
          {detail.commits.length === 0 ? (
            <Empty>No commits.</Empty>
          ) : (
            <ul className="flex flex-col">
              {detail.commits.map((c) => (
                <li
                  key={c.sha}
                  className="flex items-center gap-3 border-t border-divider py-2 text-[13px] first:border-t-0"
                >
                  <code className="shrink-0 rounded-[6px] bg-raised px-1.5 font-mono text-xs text-ink-muted">
                    {c.shortSha}
                  </code>
                  <span className="min-w-0 flex-1 truncate" title={c.message}>
                    {c.message}
                  </span>
                  <span className="shrink-0 text-xs text-ink-faint">
                    {c.authorLogin ?? c.authorName ?? ''}
                  </span>
                  <time
                    dateTime={c.committedAt}
                    className="w-14 shrink-0 text-right text-xs text-ink-faint"
                  >
                    {format(parseISO(c.committedAt), 'd MMM')}
                  </time>
                </li>
              ))}
            </ul>
          )}
          {detail.commitsTruncated && (
            <Truncated href={`${detail.htmlUrl}/commits`}>
              Showing the first {detail.commits.length} of {commitTotal} commits (at most{' '}
              {PR_DETAIL_MAX_COMMITS}).
            </Truncated>
          )}
        </Section>

        <Section title="Files changed" count={detail.changedFiles}>
          {detail.files.length === 0 ? <Empty>No files.</Empty> : <FileList files={detail.files} />}
          {detail.filesTruncated && (
            <Truncated href={`${detail.htmlUrl}/files`}>
              Showing the first {detail.files.length} of {detail.changedFiles} files (at most{' '}
              {PR_DETAIL_MAX_FILES}).
            </Truncated>
          )}
        </Section>

        <Section title="Reviews" count={detail.reviews.length}>
          {detail.reviews.length === 0 ? (
            <Empty>No reviews yet.</Empty>
          ) : (
            <ul className="flex flex-col gap-3">
              {detail.reviews.map((r) => (
                <ReviewRow key={r.id} review={r} />
              ))}
            </ul>
          )}
        </Section>

        <Section title="Linked tasks" count={detail.linkedTasks.length}>
          {detail.linkedTasks.length === 0 ? (
            <Empty>
              No task mentions #{detail.number}. Put{' '}
              <code className="rounded-[6px] bg-raised px-1 font-mono">#{detail.number}</code> or{' '}
              <code className="rounded-[6px] bg-raised px-1 font-mono">
                {detail.repoFullName}#{detail.number}
              </code>{' '}
              in a task’s title or description to link it.
            </Empty>
          ) : (
            <ul className="flex flex-col">
              {detail.linkedTasks.map((t) => (
                <li
                  key={t.id}
                  className="flex flex-col gap-1.5 border-t border-divider py-2 first:border-t-0 sm:flex-row sm:items-center sm:gap-3"
                >
                  <Link
                    href={`/tasks/${t.id}`}
                    onClick={onClose}
                    className="min-w-0 truncate rounded-[6px] text-[13px] underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring sm:flex-1"
                  >
                    {t.title}
                  </Link>
                  <span className="flex min-w-0 items-center gap-2 sm:max-w-[55%]">
                    <span className="min-w-0 flex-1 truncate text-xs text-ink-muted sm:text-right">
                      {t.projectName}
                    </span>
                    <PriorityChip priority={t.priority} />
                    <StatusChip status={t.status} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}

function ReviewSummary({ summary }: { summary: PullRequestDetail['reviewSummary'] }) {
  const { approvals, changesRequested, comments } = summary;
  const [Icon, tone, text] =
    changesRequested > 0
      ? [AlertCircle, 'text-coral', plural(changesRequested, 'change request')]
      : approvals > 0
        ? [Check, 'text-mint', plural(approvals, 'approval')]
        : [MessageSquare, 'text-ink-muted', 'No reviews yet'];
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm">
      <span className={cn('inline-flex items-center gap-1.5 font-medium', tone)}>
        <Icon className="size-4" strokeWidth={1.8} aria-hidden />
        {text}
      </span>
      {changesRequested > 0 && approvals > 0 && (
        <span className="text-xs text-ink-muted">· {plural(approvals, 'approval')}</span>
      )}
      {comments > 0 && (
        <span className="text-xs text-ink-muted">· {plural(comments, 'reviewer')} commented</span>
      )}
    </p>
  );
}

function FileList({ files }: { files: PrFile[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? files : files.slice(0, FILES_SHOWN);
  const hidden = files.length - FILES_SHOWN;
  return (
    <>
      <ul className="flex flex-col">
        {shown.map((f) => (
          <li
            key={f.filename}
            className="flex items-center gap-3 border-t border-divider py-1.5 first:border-t-0"
          >
            <FileStatus status={f.status} />
            <span
              className="min-w-0 flex-1 truncate font-mono text-xs text-ink-soft"
              title={f.previousFilename ? `${f.previousFilename} → ${f.filename}` : f.filename}
            >
              {f.previousFilename && (
                <span className="text-ink-faint">{f.previousFilename} → </span>
              )}
              {f.filename}
            </span>
            <span className="shrink-0 text-xs tabular-nums">
              <span className="text-mint">+{f.additions}</span>{' '}
              <span className="text-coral">−{f.deletions}</span>
            </span>
          </li>
        ))}
      </ul>
      {hidden > 0 && (
        <Button
          variant="ghost"
          size="sm"
          className="w-fit"
          onClick={() => {
            setAll((v) => !v);
          }}
        >
          {all ? (
            <>
              <ChevronDown strokeWidth={1.6} aria-hidden /> Show fewer
            </>
          ) : (
            <>
              <ChevronRight strokeWidth={1.6} aria-hidden /> Show {hidden} more
            </>
          )}
        </Button>
      )}
    </>
  );
}

// As in `git status --short`: Added, Deleted, Modified, Renamed, Copied.
const FILE_STATUS = {
  added: { letter: 'A', label: 'Added', tone: 'bg-mint-tint text-mint' },
  removed: { letter: 'D', label: 'Deleted', tone: 'bg-coral-tint text-coral' },
  modified: { letter: 'M', label: 'Modified', tone: 'bg-butter-tint text-butter' },
  changed: { letter: 'M', label: 'Changed', tone: 'bg-butter-tint text-butter' },
  renamed: { letter: 'R', label: 'Renamed', tone: 'bg-sky-tint text-sky' },
  copied: { letter: 'C', label: 'Copied', tone: 'bg-sky-tint text-sky' },
  unchanged: { letter: '·', label: 'Unchanged', tone: 'bg-raised text-ink-faint' },
} as const satisfies Record<PrFile['status'], { letter: string; label: string; tone: string }>;

function FileStatus({ status }: { status: PrFile['status'] }) {
  const s = FILE_STATUS[status];
  return (
    <span
      title={s.label}
      aria-label={s.label}
      className={cn(
        'inline-flex size-5 shrink-0 items-center justify-center rounded-[6px] font-mono text-[11px] font-medium',
        s.tone,
      )}
    >
      {s.letter}
    </span>
  );
}

const REVIEW_STATE = {
  APPROVED: { text: 'approved', tone: 'text-mint' },
  CHANGES_REQUESTED: { text: 'requested changes', tone: 'text-coral' },
  COMMENTED: { text: 'commented', tone: 'text-ink-muted' },
  PENDING: { text: 'review pending', tone: 'text-ink-muted' },
  DISMISSED: { text: 'review dismissed', tone: 'text-ink-faint' },
} as const satisfies Record<PrReview['state'], { text: string; tone: string }>;

function ReviewRow({ review }: { review: PrReview }) {
  const s = REVIEW_STATE[review.state];
  return (
    <li className="flex items-start gap-3">
      <Avatar className="mt-0.5 size-6">
        <AvatarImage src={review.authorAvatarUrl ?? undefined} alt="" />
        <AvatarFallback className="text-[10px]">
          {(review.authorLogin ?? '?').slice(0, 2).toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
          <span className="font-medium">{review.authorLogin ?? 'Someone'}</span>
          <span className={cn('text-xs', s.tone)}>{s.text}</span>
          {review.submittedAt && (
            <time dateTime={review.submittedAt} className="text-xs text-ink-faint">
              {ago(review.submittedAt)}
            </time>
          )}
        </p>
        {review.body && (
          <p className="mt-1 line-clamp-4 text-xs break-words whitespace-pre-wrap text-ink-muted">
            {review.body}
          </p>
        )}
      </div>
    </li>
  );
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-display text-base font-medium">
        {title}
        {count !== undefined && (
          <span className="ml-1.5 text-sm font-normal text-ink-faint">{count}</span>
        )}
      </h3>
      {children}
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-[13px] text-ink-muted">{children}</p>;
}

function Truncated({ href, children }: { href: string; children: ReactNode }) {
  return (
    <p className="text-xs text-ink-muted">
      {children}{' '}
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-ink underline underline-offset-4"
      >
        See them all on GitHub
      </a>
    </p>
  );
}

function plural(n: number, noun: string): string {
  return `${n.toLocaleString()} ${noun}${n === 1 ? '' : 's'}`;
}

function ago(iso: string): string {
  return formatDistanceToNow(parseISO(iso), { addSuffix: true });
}
