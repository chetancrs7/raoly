'use client';

import {
  getGetGithubOverviewQueryKey,
  getGetProjectGithubQueryKey,
  getListProjectReposQueryKey,
  useGetGithubStatus,
  useGetProjectGithub,
  useSyncProjectGithub,
  useUnlinkProjectRepo,
} from '@pm/api-client';
import type { GithubActivityItem, ProjectGithubView } from '@pm/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/api-error';

import { ContributionHeatmap } from './contribution-heatmap';
import { ActivityFeed, RepoCard, SyncNow, useSyncWatch } from './github-ui';
import { LinkRepoDialog } from './link-repo-dialog';
import { type OpenPullRequest, PullRequestDetailDialog } from './pull-request-detail-dialog';

/**
 * Project.html's GitHub tab, in GitHub.html's style for one project: its
 * linked repos, commits per day over 13 weeks, and recent commits and pull
 * requests. Shows what's been synced even while GitHub is disconnected.
 */
export function ProjectGithubTab({ projectId }: { projectId: string }) {
  const qc = useQueryClient();
  const status = useGetGithubStatus();
  const watch = useSyncWatch();
  const view = useGetProjectGithub(projectId, {
    query: { refetchInterval: (q) => watch.refetchInterval(q.state.data?.lastSyncedAt) },
  });
  const sync = useSyncProjectGithub();
  const unlink = useUnlinkProjectRepo();
  const [linkOpen, setLinkOpen] = useState(false);
  const connected = status.data?.connected === true;

  async function onUnlink(linkId: string, name: string) {
    try {
      await unlink.mutateAsync({ id: projectId, linkId });
      toast.success(`Unlinked ${name}`, {
        description: 'Its synced commits and pull requests are gone too.',
      });
      await Promise.all([
        qc.invalidateQueries({ queryKey: getGetProjectGithubQueryKey(projectId) }),
        qc.invalidateQueries({ queryKey: getListProjectReposQueryKey(projectId) }),
        qc.invalidateQueries({ queryKey: getGetGithubOverviewQueryKey() }),
      ]);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  if (view.isPending || status.isPending) {
    return (
      <div className="flex flex-col gap-4" aria-busy aria-label="Loading GitHub">
        <Skeleton className="h-10 w-full max-w-md" />
        <Skeleton className="h-32 w-full rounded-card" />
        <Skeleton className="h-48 w-full rounded-card" />
      </div>
    );
  }
  if (view.isError) {
    return (
      <p className="text-sm text-coral">
        Couldn’t load GitHub: {getErrorMessage(view.error)}{' '}
        <button type="button" className="underline" onClick={() => void view.refetch()}>
          Try again
        </button>
      </p>
    );
  }

  const v = view.data;
  const hasRepos = v.linkedRepos.length > 0;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        {hasRepos && (
          <SyncNow
            lastSyncedAt={v.lastSyncedAt}
            syncing={watch.watching(v.lastSyncedAt)}
            disabled={!connected}
            onSync={async () => {
              await sync.mutateAsync({ id: projectId });
              watch.start();
            }}
          />
        )}
        <span className="flex-1" />
        <Button
          disabled={!connected}
          onClick={() => {
            setLinkOpen(true);
          }}
        >
          <Plus strokeWidth={1.6} aria-hidden /> Link repository
        </Button>
      </div>

      {!connected && (
        <p className="rounded-[14px] bg-raised px-4 py-3 text-[13px] text-ink-soft">
          {hasRepos
            ? 'GitHub isn’t connected, so these repos aren’t syncing. '
            : 'Connect GitHub to link this project’s repositories. '}
          <Link href="/settings/integrations" className="text-ink underline underline-offset-4">
            Integrations
          </Link>
        </p>
      )}

      {hasRepos ? (
        <>
          <div className="flex flex-wrap gap-4">
            {v.linkedRepos.map((r) => (
              <RepoCard
                key={r.id}
                repo={r}
                stats={[]}
                unlinking={unlink.isPending}
                onUnlink={() => void onUnlink(r.id, r.fullName)}
              />
            ))}
          </div>
          <section
            aria-labelledby="project-contributions"
            className="flex min-w-0 flex-col gap-3.5 rounded-card border border-border bg-surface p-5"
          >
            <div className="flex flex-wrap items-center gap-3">
              <h2 id="project-contributions" className="flex-1 font-display text-lg font-medium">
                Contributions · last 13 weeks
              </h2>
              <span className="text-xs text-ink-muted">
                {v.stats.commitsLast90d} commits · {v.stats.activeDaysLast90d} active days in 90
                days · {v.stats.openPullRequests} open PRs
              </span>
            </div>
            <ContributionHeatmap days={v.stats.heatmap} />
          </section>
          <ProjectActivity projectId={projectId} view={v} />
        </>
      ) : (
        connected && (
          <section className="flex flex-col items-center gap-2 rounded-card border border-dashed border-border-strong p-10 text-center">
            <h2 className="font-display text-lg font-normal">No repositories linked</h2>
            <p className="max-w-sm text-sm text-ink-muted">
              Link one to see its commits, pull requests and a contribution heatmap here.
            </p>
          </section>
        )
      )}

      <LinkRepoDialog open={linkOpen} onOpenChange={setLinkOpen} projectId={projectId} />
    </div>
  );
}

function ProjectActivity({ projectId, view }: { projectId: string; view: ProjectGithubView }) {
  const [pull, setPull] = useState<OpenPullRequest | null>(null);
  const items = useMemo<GithubActivityItem[]>(
    () =>
      [
        ...view.commits.map((commit): GithubActivityItem => ({
          kind: 'commit',
          at: commit.committedAt,
          commit,
        })),
        ...view.pullRequests.map((pullRequest): GithubActivityItem => ({
          kind: 'pull_request',
          at: pullRequest.updatedAt,
          pullRequest,
        })),
      ].sort((a, b) => b.at.localeCompare(a.at)),
    [view],
  );
  return (
    <>
      <ActivityFeed
        items={items}
        showRepo={view.linkedRepos.length > 1}
        limit={15}
        onOpenPullRequest={(pr) => {
          setPull({ linkId: pr.repoId, number: pr.number });
        }}
      />
      <PullRequestDetailDialog
        projectId={projectId}
        pull={pull}
        onClose={() => {
          setPull(null);
        }}
      />
    </>
  );
}
