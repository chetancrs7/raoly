import { Injectable } from '@nestjs/common';
import { db, sql } from '@pm/db';
import type { CommitActivityResponse, TimeHeatmapResponse } from '@pm/shared';

const EMPTY_COMMITS: CommitActivityResponse = {
  days: [],
  projects: [],
  cells: [],
  max: 0,
  total: 0,
};

/**
 * Read-only aggregates for the dashboard. Every query is scoped to the user;
 * the grids come back dense (zeros included) so the client only draws.
 * `timeZone` must already be a zone Postgres knows (see the service).
 */
@Injectable()
export class AnalyticsRepository {
  async hasGithub(userId: string): Promise<boolean> {
    const rows = await db.execute<{ found: number }>(
      sql`select 1 as found from github_accounts where user_id = ${userId} limit 1`,
    );
    return rows.length > 0;
  }

  /**
   * Commits per project per day over the last `days` calendar days in
   * `timeZone`, today included. Projects without a commit in the window are
   * left out; synced commits of a GitHub account since disconnected aren't
   * counted (the service checks first).
   */
  async commitActivity(
    userId: string,
    days: number,
    timeZone: string,
  ): Promise<CommitActivityResponse> {
    const today = sql`(now() at time zone ${timeZone})::date`;
    const first = sql`(${today} - ${days - 1}::int)`;

    const [dayRows, counts] = await Promise.all([
      db.execute<{ day: string }>(sql`
        select to_char(d, 'YYYY-MM-DD') as day
        from generate_series(${first}, ${today}, interval '1 day') as d
        order by d`),
      // Bounds as instants (local midnights), so the committed_at index applies.
      db.execute<{
        project_id: string;
        project_name: string;
        project_color: string | null;
        day: string;
        count: number;
      }>(sql`
        select p.id as project_id, p.name as project_name, p.color as project_color,
          to_char(gc.committed_at at time zone ${timeZone}, 'YYYY-MM-DD') as day,
          count(*)::int as count
        from github_commits gc
        join project_repos pr on pr.id = gc.repo_id
        join projects p on p.id = pr.project_id
        where p.user_id = ${userId}
          and gc.committed_at >= (${first})::timestamp at time zone ${timeZone}
          and gc.committed_at < (${today} + 1)::timestamp at time zone ${timeZone}
        group by 1, 2, 3, 4`),
    ]);
    if (counts.length === 0) return EMPTY_COMMITS;

    const dayList = dayRows.map((r) => r.day);
    const dayIndex = new Map(dayList.map((d, i) => [d, i]));
    const projects = new Map<string, { id: string; name: string; color: string | null }>();
    for (const r of counts) {
      projects.set(r.project_id, {
        id: r.project_id,
        name: r.project_name,
        color: r.project_color,
      });
    }
    const projectList = [...projects.values()].sort(
      (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
    );
    const row = new Map(projectList.map((p, i) => [p.id, i]));
    const cells = projectList.map(() => dayList.map(() => 0));

    let total = 0;
    for (const r of counts) {
      const d = dayIndex.get(r.day);
      const p = row.get(r.project_id);
      if (d === undefined || p === undefined) continue;
      cells[p][d] += r.count;
      total += r.count;
    }
    const max = Math.max(0, ...cells.flat());
    return { days: dayList, projects: projectList, cells, max, total };
  }

  /**
   * Minutes tracked per (weekday, hour) in `timeZone`, for finished entries
   * started in the last `weeks` weeks. An entry covers `durationMinutes` from
   * its start and is split across the hours it touches, so 9:30–11:00 adds
   * 30 to 9h and 60 to 10h. Cells are rounded to whole minutes.
   */
  async timeHeatmap(
    userId: string,
    weeks: number,
    timeZone: string,
  ): Promise<Omit<TimeHeatmapResponse, 'timezone'>> {
    const rows = await db.execute<{ dow: number; hr: number; minutes: number }>(sql`
      with e as (
        select started_at at time zone ${timeZone} as s,
          (started_at + duration_minutes * interval '1 minute') at time zone ${timeZone} as f
        from time_entries
        where user_id = ${userId}
          and ended_at is not null
          and duration_minutes > 0
          and started_at >= now() - ${weeks * 7}::int * interval '1 day'
      )
      select (extract(isodow from h)::int - 1) as dow,
        extract(hour from h)::int as hr,
        round(sum(extract(epoch from least(e.f, h + interval '1 hour') - greatest(e.s, h)) / 60))::int as minutes
      from e
      cross join lateral generate_series(date_trunc('hour', e.s), e.f, interval '1 hour') as h
      where h < e.f
      group by 1, 2`);

    const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
    for (const r of rows) {
      if (r.dow >= 0 && r.dow < 7 && r.hr >= 0 && r.hr < 24) grid[r.dow][r.hr] = r.minutes;
    }
    const flat = grid.flat();
    return {
      grid,
      max: Math.max(0, ...flat),
      totalMinutes: flat.reduce((a, b) => a + b, 0),
      weeksCount: weeks,
    };
  }
}
