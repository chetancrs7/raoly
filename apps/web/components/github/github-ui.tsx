'use client';

import type { GithubActivityItem, GithubPullRequest, LinkedRepo } from '@pm/shared';
import { GITHUB_SYNC_LABEL } from '@pm/shared';
import { differenceInMinutes, formatDistanceToNowStrict, parseISO } from 'date-fns';
import { CodeXml, ExternalLink, Loader2, RefreshCw, Unlink } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { getErrorMessage } from '@/lib/api-error';
import { cn } from '@/lib/utils';

/** docs/design GitHub.html and Main.html heat levels, shared with the dashboard. */
export { GREEN_LEVELS, level, LILAC_LEVELS } from '@/lib/heat';

/** "12m", "2h", "3d", "5w": the design's activity feed. */
export function shortAgo(iso: string): string {
  const mins = Math.max(0, differenceInMinutes(new Date(), parseISO(iso)));
  if (mins < 60) return `${String(Math.max(1, mins))}m`;
  if (mins < 60 * 24) return `${String(Math.floor(mins / 60))}h`;
  if (mins < 60 * 24 * 7) return `${String(Math.floor(mins / 1440))}d`;
  return `${String(Math.floor(mins / 10080))}w`;
}

/**
 * Polls a GitHub read while a sync just asked for is running: until its
 * `lastSyncedAt` moves past the click, or 30 s. Pass `refetchInterval` to
 * the query.
 */
export function useSyncWatch() {
  const [from, setFrom] = useState<number | null>(null);
  return {
    start: () => {
      setFrom(Date.now());
    },
    watching: (lastSyncedAt: string | null | undefined) =>
      from !== null &&
      Date.now() - from < 30_000 &&
      !(lastSyncedAt && Date.parse(lastSyncedAt) >= from),
    refetchInterval: (lastSyncedAt: string | null | undefined) =>
      from !== null &&
      Date.now() - from < 30_000 &&
      !(lastSyncedAt && Date.parse(lastSyncedAt) >= from)
        ? 2000
        : false,
  };
}

/** "Synced 12 min ago · every 30 min" and Sync now. */
export function SyncNow({
  lastSyncedAt,
  syncing,
  disabled,
  onSync,
}: {
  lastSyncedAt: string | null;
  syncing: boolean;
  disabled?: boolean;
  onSync: () => Promise<unknown>;
}) {
  const [asking, setAsking] = useState(false);
  async function click() {
    setAsking(true);
    try {
      await onSync();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setAsking(false);
    }
  }
  const busy = asking || syncing;
  return (
    <>
      <span className="text-[13px] text-ink-muted" aria-live="polite">
        {busy
          ? 'Syncing…'
          : lastSyncedAt
            ? `Synced ${formatDistanceToNowStrict(parseISO(lastSyncedAt), { addSuffix: true })} · ${GITHUB_SYNC_LABEL}`
            : `Not synced yet · ${GITHUB_SYNC_LABEL}`}
      </span>
      <Button variant="secondary" disabled={busy || disabled} onClick={() => void click()}>
        {busy ? (
          <Loader2 className="animate-spin" aria-hidden />
        ) : (
          <RefreshCw strokeWidth={1.6} aria-hidden />
        )}
        Sync now
      </Button>
    </>
  );
}

/** GitHub.html's repo card. `onUnlink` adds the unlink button (the project tab). */
export function RepoCard({
  repo,
  project,
  stats,
  onUnlink,
  unlinking,
}: {
  repo: LinkedRepo;
  project?: { name: string; color: string | null };
  stats: { label: string; value: number }[];
  onUnlink?: () => void;
  unlinking?: boolean;
}) {
  return (
    <section
      aria-label={repo.fullName}
      className="flex min-w-0 flex-[1_1_260px] flex-col gap-2.5 rounded-card border border-border bg-surface p-5"
    >
      <div className="flex items-center gap-2">
        <CodeXml className="size-[18px] shrink-0 text-ink-muted" strokeWidth={1.6} aria-hidden />
        <a
          href={`https://github.com/${repo.fullName}`}
          target="_blank"
          rel="noreferrer"
          className="min-w-0 flex-1 truncate font-mono text-sm underline-offset-4 hover:underline"
        >
          {repo.fullName}
          <span className="sr-only"> (opens GitHub in a new tab)</span>
        </a>
        {onUnlink && (
          <Button
            variant="ghost"
            size="icon-sm"
            className="size-7 shrink-0"
            disabled={unlinking}
            aria-label={`Unlink ${repo.fullName}`}
            onClick={onUnlink}
          >
            <Unlink strokeWidth={1.6} aria-hidden />
          </Button>
        )}
      </div>
      {project && (
        <div className="flex items-center gap-2 text-[13px] text-ink-muted">
          <span
            aria-hidden
            className="size-2.5 shrink-0 rounded-full border-2"
            style={{ borderColor: project.color ?? 'var(--color-ink-faint)' }}
          />
          <span className="truncate">Linked to {project.name}</span>
        </div>
      )}
      <div className="flex flex-wrap gap-4 text-[13px]">
        {stats.map((s) => (
          <span key={s.label}>
            <b className="font-display text-xl font-normal">{s.value}</b>{' '}
            <span className="text-ink-muted">{s.label}</span>
          </span>
        ))}
      </div>
      {repo.syncError ? (
        <p className="line-clamp-2 text-xs text-coral" title={repo.syncError}>
          {repo.syncError}
        </p>
      ) : !repo.lastSyncedAt ? (
        <p className="text-xs text-ink-faint">Syncing for the first time…</p>
      ) : stats.length === 0 ? (
        <p className="text-xs text-ink-faint">
          Synced {formatDistanceToNowStrict(parseISO(repo.lastSyncedAt), { addSuffix: true })}
        </p>
      ) : null}
    </section>
  );
}

type FeedTab = 'all' | 'commits' | 'pulls';
const FEED_TABS = [
  { value: 'all', label: 'All' },
  { value: 'commits', label: 'Commits' },
  { value: 'pulls', label: 'Pull requests' },
] as const;

const PR_STATE: Record<string, string> = {
  open: 'Open',
  draft: 'Draft',
  merged: 'Merged',
  closed: 'Closed',
};

/** GitHub.html's Activity card: commits and pull requests, newest first. */
export function ActivityFeed({
  items,
  showRepo = true,
  limit,
  onOpenPullRequest,
}: {
  items: GithubActivityItem[];
  showRepo?: boolean;
  limit?: number;
  /** Given: a pull request's title opens its detail, and a small icon links to GitHub. */
  onOpenPullRequest?: (pullRequest: GithubPullRequest) => void;
}) {
  const [tab, setTab] = useState<FeedTab>('all');
  const shown = items
    .filter((a) =>
      tab === 'all' ? true : tab === 'commits' ? a.kind === 'commit' : a.kind === 'pull_request',
    )
    .slice(0, limit);
  return (
    <section
      aria-labelledby="github-activity"
      className="flex min-w-0 flex-col gap-3.5 rounded-card border border-border bg-surface p-5"
    >
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="github-activity" className="flex-1 font-display text-lg font-medium">
          Activity
        </h2>
        <SegmentedControl
          aria-label="Activity type"
          value={tab}
          onValueChange={setTab}
          options={FEED_TABS}
        />
      </div>
      {shown.length === 0 ? (
        <p className="border-t border-divider pt-3 text-sm text-ink-faint">
          {tab === 'pulls'
            ? 'No pull requests yet.'
            : tab === 'commits'
              ? 'No commits in this window.'
              : 'Nothing synced yet.'}
        </p>
      ) : (
        <ul>
          {shown.map((a) => {
            const isCommit = a.kind === 'commit';
            const title = isCommit ? (a.commit.message.split('\n')[0] ?? '') : a.pullRequest.title;
            const ref = isCommit ? a.commit.sha.slice(0, 7) : `#${String(a.pullRequest.number)}`;
            const href = isCommit ? a.commit.htmlUrl : a.pullRequest.htmlUrl;
            const repo = isCommit ? a.commit.repoFullName : a.pullRequest.repoFullName;
            const state = isCommit
              ? null
              : a.pullRequest.isDraft && a.pullRequest.state === 'open'
                ? 'draft'
                : a.pullRequest.state;
            return (
              <li
                key={`${a.kind}-${repo}-${isCommit ? a.commit.sha : ref}`}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-divider py-3"
              >
                <span
                  className={cn(
                    'inline-flex h-6 items-center rounded-full px-2.5 text-xs font-medium whitespace-nowrap',
                    isCommit ? 'bg-raised text-ink-soft' : 'bg-lilac-tint text-lilac',
                  )}
                >
                  {isCommit ? 'Commit' : 'PR'}
                </span>
                <span className="min-w-0 flex-[1_1_240px] text-sm">
                  {!isCommit && onOpenPullRequest ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onOpenPullRequest(a.pullRequest);
                        }}
                        className="rounded-[6px] text-left underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {title}
                      </button>
                      <a
                        href={a.pullRequest.htmlUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Open #${String(a.pullRequest.number)} on GitHub`}
                        title="Open on GitHub"
                        className="ml-1.5 inline-flex size-5 items-center justify-center rounded-[6px] align-middle text-ink-faint outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <ExternalLink className="size-3" strokeWidth={1.6} aria-hidden />
                      </a>
                    </>
                  ) : href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="underline-offset-4 hover:underline"
                    >
                      {title}
                    </a>
                  ) : (
                    title
                  )}
                  {state && (
                    <span
                      className={cn(
                        'ml-2 text-xs',
                        state === 'open'
                          ? 'text-mint'
                          : state === 'merged'
                            ? 'text-lilac'
                            : 'text-ink-faint',
                      )}
                    >
                      {PR_STATE[state]}
                    </span>
                  )}
                </span>
                <span className="font-mono text-xs text-ink-faint">{ref}</span>
                {showRepo && (
                  <span className="w-[140px] truncate text-xs text-ink-muted" title={repo}>
                    {repo}
                  </span>
                )}
                <time
                  dateTime={a.at}
                  title={new Date(a.at).toLocaleString()}
                  className="w-10 text-right text-xs text-ink-faint"
                >
                  {shortAgo(a.at)}
                </time>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
