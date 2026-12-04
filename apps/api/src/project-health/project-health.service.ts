import { ConflictException, Injectable, Logger } from '@nestjs/common';
import type {
  ApiError,
  ProjectHealth,
  ProjectHealthSummary,
  ProjectHealthSummaryItem,
  ProjectHealthWithHistory,
} from '@pm/shared';

import { ProjectsService } from '../projects';
import { UserTimeZoneService } from '../time-zone';
import { computeHealth } from './health-calculator';
import { HealthDataGathererService } from './health-data-gatherer.service';
import { ProjectHealthRepository } from './project-health.repository';

/** The Health tab's trend: 90 days of daily points (the design's "Last 90 days"). */
const HISTORY_DAYS = 90;

/**
 * Project health: computed from the project's data, saved as a snapshot
 * (the nightly run and Recompute), read back with its history. Archived and
 * completed projects aren't recomputed: their last score stays as it was.
 */
@Injectable()
export class ProjectHealthService {
  private readonly logger = new Logger(ProjectHealthService.name);

  constructor(
    private readonly gatherer: HealthDataGathererService,
    private readonly repo: ProjectHealthRepository,
    private readonly projects: ProjectsService,
    private readonly zones: UserTimeZoneService,
  ) {}

  /** Computes and saves a snapshot. The project must be the caller's and active. */
  private async snapshot(project: { id: string; budgetMinutes: number | null }) {
    const health = computeHealth(await this.gatherer.gather(project));
    await this.repo.save(health);
    return health;
  }

  /**
   * The latest score and its breakdown, with 90 days of history. Computed
   * (and saved) when there's no snapshot yet, or with `recompute`. 404 if
   * the project isn't yours.
   */
  async get(
    userId: string,
    projectId: string,
    opts: { recompute?: boolean } = {},
  ): Promise<ProjectHealthWithHistory> {
    const project = await this.projects.get(userId, projectId);
    const live = project.status === 'active';
    let latest = await this.repo.latest(projectId);
    if (live && (!latest || opts.recompute)) latest = await this.snapshot(project);
    // An archived project with no snapshot: show what it scores, but don't save it.
    latest ??= computeHealth(await this.gatherer.gather(project));
    const history = await this.repo.history(projectId, HISTORY_DAYS, await this.zones.get(userId));
    return { ...latest, live, history };
  }

  /** Saves a fresh snapshot. 404 if not yours; 409 for an archived or completed project. */
  async recompute(userId: string, projectId: string): Promise<ProjectHealth> {
    const project = await this.projects.get(userId, projectId);
    if (project.status !== 'active') {
      throw new ConflictException({
        error: {
          code: 'CONFLICT',
          message: `This project is ${project.status}: its last score is kept as it was.`,
        },
      } satisfies ApiError);
    }
    return { ...(await this.snapshot(project)), live: true };
  }

  /**
   * Your active projects, lowest score first (what needs attention). One
   * without a snapshot yet gets one now.
   */
  async summary(userId: string): Promise<ProjectHealthSummary> {
    const items: ProjectHealthSummaryItem[] = [];
    for (const p of await this.repo.activeProjects(userId)) {
      const latest = (await this.repo.latest(p.id)) ?? (await this.snapshot(p));
      const weekAgo = await this.repo.scoreWeekAgo(p.id);
      const weakest = latest.components
        .filter((c) => c.present && c.weight > 0)
        .sort((a, b) => a.value - b.value)
        .at(0);
      items.push({
        projectId: p.id,
        projectName: p.name,
        projectColor: p.color,
        score: latest.score,
        scoreLabel: latest.scoreLabel,
        delta7d: weekAgo === null ? 0 : latest.score - weekAgo,
        weakest: weakest && weakest.value < 1 ? `${weakest.label}: ${weakest.detail}` : null,
      });
    }
    items.sort((a, b) => a.score - b.score || a.projectName.localeCompare(b.projectName));
    return { projects: items };
  }

  /** The nightly run: a snapshot for every active project. One failing doesn't stop the rest. */
  async snapshotAllActive(): Promise<{ computed: number; failed: number }> {
    let computed = 0;
    let failed = 0;
    for (const p of await this.repo.allActiveProjects()) {
      try {
        await this.snapshot(p);
        computed++;
      } catch (err) {
        failed++;
        this.logger.warn(
          `Health for project ${p.id} failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
    return { computed, failed };
  }
}
