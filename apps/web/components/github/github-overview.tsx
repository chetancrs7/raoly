'use client';

import { useGetGithubOverview, useGetGithubStatus, useSyncGithub } from '@pm/api-client';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/api-error';

import { ActivityFeed, RepoCard, SyncNow, useSyncWatch } from './github-ui';
import { LinkRepoDialog } from './link-repo-dialog';
import { WeeklyGrid } from './weekly-grid';

/**
 * docs/design GitHub.html: who's connected and when it last synced, every
 * linked repo with its project, commits per week per project, and recent
 * commits and pull requests. Issues aren't synced (out of scope), so their
 * counts and tab are left out.
 */
export function GithubOverview() {
  const status = useGetGithubStatus();
  const watch = useSyncWatch();
  const overview = useGetGithubOverview({
    query: { refetchInterval: (q) => watch.refetchInterval(q.state.data?.lastSyncedAt) },
  });
  const sync = useSyncGithub();
  const [linkOpen, setLinkOpen] = useState(false);
  const connected = status.data?.connected === true;
  const o = overview.data;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="flex-[1_1_260px] font-display text-[34px] leading-tight font-normal">
          GitHub
        </h1>
        {status.data &&
          (connected ? (
            <Badge variant="mint" className="h-8 px-3 text-[13px]">
              ● Connected as @{status.data.username}
            </Badge>
          ) : (
            <Link href="/settings/integrations">
              <Badge variant="default" className="h-8 px-3 text-[13px] hover:text-ink">
                Not connected · Connect
              </Badge>
            </Link>
          ))}
        {o && o.repos.length > 0 && (
          <SyncNow
            lastSyncedAt={o.lastSyncedAt}
            syncing={watch.watching(o.lastSyncedAt)}
            disabled={!connected}
            onSync={async () => {
              await sync.mutateAsync();
              watch.start();
            }}
          />
        )}
        <Button
          disabled={!connected}
          onClick={() => {
            setLinkOpen(true);
          }}
        >
          <Plus strokeWidth={1.6} aria-hidden /> Link repository
        </Button>
      </header>

      {overview.isPending ? (
        <div className="flex flex-col gap-4" aria-busy aria-label="Loading GitHub">
          <div className="flex flex-wrap gap-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-[132px] flex-[1_1_260px] rounded-card" />
            ))}
          </div>
          <Skeleton className="h-48 w-full rounded-card" />
        </div>
      ) : overview.isError ? (
        <p className="text-sm text-coral">
          Couldn’t load GitHub: {getErrorMessage(overview.error)}{' '}
          <button type="button" className="underline" onClick={() => void overview.refetch()}>
            Try again
          </button>
        </p>
      ) : o && o.repos.length === 0 ? (
        <section className="flex flex-col items-center gap-2 rounded-card border border-dashed border-border-strong p-10 text-center">
          <h2 className="font-display text-lg font-normal">No repositories linked yet</h2>
          <p className="max-w-md text-sm text-ink-muted">
            {connected
              ? 'Link a repository to a project: its commits and pull requests sync every 30 minutes.'
              : 'Connect GitHub with a personal access token in Settings → Integrations, then link repositories to your projects.'}
          </p>
        </section>
      ) : (
        o && (
          <>
            <div className="flex flex-wrap gap-4">
              {o.repos.map((r) => (
                <RepoCard
                  key={r.id}
                  repo={r}
                  project={{ name: r.projectName, color: r.projectColor }}
                  stats={[
                    { label: 'commits / wk', value: r.commitsLast7d },
                    { label: 'open PRs', value: r.openPullRequests },
                  ]}
                />
              ))}
            </div>
            <WeeklyGrid overview={o} />
            <ActivityFeed items={o.activity} />
          </>
        )
      )}

      <LinkRepoDialog open={linkOpen} onOpenChange={setLinkOpen} />
    </div>
  );
}
