import type { GithubOverview } from '@pm/shared';
import { format, parseISO } from 'date-fns';

import { GREEN_LEVELS, level } from './github-ui';

/**
 * GitHub.html's "Contributions across projects": a row per project, a cell
 * per week (16, oldest first), green by how many commits.
 */
export function WeeklyGrid({ overview }: { overview: GithubOverview }) {
  const max = Math.max(0, ...overview.grid.flatMap((g) => g.counts));
  return (
    <section
      aria-labelledby="github-grid"
      className="flex min-w-0 flex-col gap-3.5 rounded-card border border-border bg-surface p-5"
    >
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="github-grid" className="flex-1 font-display text-lg font-medium">
          Contributions across projects · last {overview.weeks.length} weeks
        </h2>
        <span className="text-xs text-ink-muted">Each cell = one week of commits</span>
      </div>
      {overview.grid.length === 0 ? (
        <p className="text-sm text-ink-faint">
          Link a repository to a project to see its weeks here.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="border-separate border-spacing-1.5">
            <caption className="sr-only">Commits per week for each project</caption>
            <thead className="sr-only">
              <tr>
                <th scope="col">Project</th>
                {overview.weeks.map((w) => (
                  <th key={w} scope="col">
                    Week of {w}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {overview.grid.map((row) => (
                <tr key={row.projectId}>
                  <th
                    scope="row"
                    className="w-[150px] max-w-[150px] truncate pr-1.5 text-left text-[13px] font-normal text-ink-soft"
                  >
                    {row.projectName}
                  </th>
                  {row.counts.map((n, i) => {
                    const week = overview.weeks[i] ?? '';
                    return (
                      <td key={week} className="p-0">
                        <span
                          className="block h-5 w-7 rounded-[5px]"
                          style={{ background: GREEN_LEVELS[level(n, max)] }}
                          title={`${String(n)} ${n === 1 ? 'commit' : 'commits'}, week of ${format(parseISO(week), 'd MMM')}`}
                        >
                          <span className="sr-only">{n}</span>
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
