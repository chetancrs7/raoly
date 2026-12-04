'use client';

import {
  getGetGithubOverviewQueryKey,
  getGetProjectGithubQueryKey,
  getListProjectReposQueryKey,
  useLinkProjectRepo,
  useListGithubRepos,
  useListProjectRepos,
  useListProjects,
} from '@pm/api-client';
import type { GithubRepoSummary } from '@pm/shared';
import { useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNowStrict, parseISO } from 'date-fns';
import { Lock, Search } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/api-error';

/**
 * Link repository: your 300 most recently updated GitHub repos, filtered as
 * you type; ones already linked to the project are marked. From a project
 * the project is fixed; from /github you pick it first.
 */
export function LinkRepoDialog({
  open,
  onOpenChange,
  projectId: fixedProjectId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId?: string;
}) {
  const qc = useQueryClient();
  const ids = { filter: useId(), project: useId() };
  const [q, setQ] = useState('');
  const projects = useListProjects(
    { pageSize: 100 },
    { query: { enabled: open && !fixedProjectId } },
  );
  const [pickedProject, setPickedProject] = useState('');
  const projectId = fixedProjectId ?? pickedProject;
  const repos = useListGithubRepos({ query: { enabled: open, staleTime: 60_000 } });
  const linked = useListProjectRepos(projectId, { query: { enabled: open && Boolean(projectId) } });
  const link = useLinkProjectRepo();

  const linkedIds = useMemo(
    () => new Set((linked.data ?? []).map((r) => r.githubRepoId)),
    [linked.data],
  );
  const filtered = useMemo(() => {
    const all = repos.data?.repos ?? [];
    const needle = q.trim().toLowerCase();
    return needle ? all.filter((r) => r.fullName.toLowerCase().includes(needle)) : all;
  }, [repos.data, q]);

  async function pick(repo: GithubRepoSummary) {
    if (!projectId) return;
    try {
      const row = await link.mutateAsync({ id: projectId, data: { githubRepoId: repo.id } });
      toast.success(`Linked ${row.fullName}`, {
        description: 'Syncing its commits and pull requests now.',
      });
      await Promise.all([
        qc.invalidateQueries({ queryKey: getListProjectReposQueryKey(projectId) }),
        qc.invalidateQueries({ queryKey: getGetProjectGithubQueryKey(projectId) }),
        qc.invalidateQueries({ queryKey: getGetGithubOverviewQueryKey() }),
      ]);
      onOpenChange(false);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setQ('');
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Link a repository</DialogTitle>
          <DialogDescription>
            Commits and pull requests sync now, then every 30 minutes.
          </DialogDescription>
        </DialogHeader>

        {!fixedProjectId && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor={ids.project} className="text-sm font-medium">
              Project
            </label>
            <NativeSelect
              id={ids.project}
              value={pickedProject}
              onChange={(e) => {
                setPickedProject(e.target.value);
              }}
            >
              <option value="">Choose a project…</option>
              {(projects.data?.items ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}

        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint"
            strokeWidth={1.6}
            aria-hidden
          />
          <Input
            id={ids.filter}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
            }}
            placeholder="Filter repositories…"
            aria-label="Filter repositories"
            className="pl-9"
          />
        </div>

        <div className="max-h-[400px] min-h-[120px] overflow-y-auto rounded-[14px] border border-border">
          {repos.isPending ? (
            <div className="flex flex-col gap-2 p-3">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full rounded-[10px]" />
              ))}
            </div>
          ) : repos.isError ? (
            <p className="p-6 text-center text-sm text-coral">{getErrorMessage(repos.error)}</p>
          ) : filtered.length === 0 ? (
            <p className="p-6 text-center text-sm text-ink-faint">
              {q ? 'No repositories match.' : 'Your token can’t see any repositories.'}
            </p>
          ) : (
            <ul className="divide-y divide-divider">
              {filtered.map((repo) => {
                const isLinked = linkedIds.has(repo.id);
                return (
                  <li key={repo.id}>
                    <button
                      type="button"
                      disabled={isLinked || !projectId || link.isPending}
                      onClick={() => void pick(repo)}
                      className="flex w-full items-start gap-3 px-3 py-2.5 text-left transition-colors duration-160 ease-raoly outline-none hover:bg-raised focus-visible:bg-raised disabled:cursor-not-allowed disabled:hover:bg-transparent"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-mono text-[13px]">{repo.fullName}</span>
                          {repo.private && (
                            <Lock
                              className="size-3 shrink-0 text-ink-faint"
                              strokeWidth={1.6}
                              aria-label="Private"
                            />
                          )}
                          {isLinked && <Badge variant="mint">Linked</Badge>}
                        </div>
                        {repo.description && (
                          <p className="truncate text-xs text-ink-muted">{repo.description}</p>
                        )}
                        <p className="text-xs text-ink-faint">
                          Updated{' '}
                          {formatDistanceToNowStrict(parseISO(repo.updatedAt), { addSuffix: true })}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {!projectId && !fixedProjectId && (
          <p className="text-xs text-ink-faint">Choose a project, then a repository.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
