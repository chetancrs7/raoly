import {
  HEALTH_WEIGHTS,
  type HealthComponent,
  type HealthComponentKey,
  healthLabel,
  type ProjectHealth,
} from '@pm/shared';

/** Everything the formula reads, fetched beforehand (HealthDataGatherer). */
export interface ProjectHealthInput {
  projectId: string;
  /** The project's total budget, or null. */
  budgetMinutes: number | null;
  /** All time tracked on the project, ever (the budget is a total). */
  trackedMinutesTotal: number;
  /** Latest task change or time entry start. */
  lastActivityAt: Date | null;
  /** Tasks completed in the last 30 days. */
  completedTasks30d: { completedAt: Date; dueAt: Date | null }[];
  /** Tasks still to do (todo, in progress, blocked). */
  openTasks: { dueAt: Date | null }[];
  completedLast14d: number;
  completedPrior14d: number;
  commitsLast14d: number;
  hasGithubRepo: boolean;
  now: Date;
}

/** What a component scores when there's nothing to measure: leaning positive, not a penalty. */
export const NEUTRAL = 0.7;
const DAY_MS = 86_400_000;
/** Activity fades to 0 over this many days. */
const ACTIVITY_DAYS = 14;
/** Commits in 14 days that count as fully active. */
const COMMIT_TARGET = 5;

interface Part {
  key: HealthComponentKey;
  label: string;
  value: number;
  detail: string;
  present: boolean;
}

const plural = (n: number, one: string, many = `${one}s`) => `${String(n)} ${n === 1 ? one : many}`;

const hours = (minutes: number) => {
  const h = minutes / 60;
  return `${h < 10 ? (Math.round(h * 10) / 10).toString() : String(Math.round(h))}h`;
};

/**
 * The health formula. Pure: same input, same output. Each component is 0–1;
 * one with no data scores the neutral 0.7 and is marked not present. Without
 * a linked GitHub repo, commits' weight (0.10) is shared out in proportion,
 * so the other five still sum to 1. The score is computed from exact values;
 * the per-component numbers are rounded for display.
 */
export function computeHealth(input: ProjectHealthInput): Omit<ProjectHealth, 'live'> {
  const { now } = input;

  // 1. Deadline adherence: completed on or before the due date, last 30 days.
  const done = input.completedTasks30d.length;
  const onTime = input.completedTasks30d.filter((t) => !t.dueAt || t.completedAt <= t.dueAt).length;
  const deadline: Part = {
    key: 'deadlineAdherence',
    label: 'Deadline adherence',
    value: done === 0 ? NEUTRAL : onTime / done,
    detail:
      done === 0
        ? 'No tasks completed in the last 30 days'
        : `${String(onTime)} of ${plural(done, 'task')} completed on time (30 days)`,
    present: done > 0,
  };

  // 2. Time budget: how much of the project's budget is left.
  const budget = input.budgetMinutes ?? 0;
  const burn = budget > 0 ? input.trackedMinutesTotal / budget : 0;
  const timeBudget: Part = {
    key: 'timeBudgetBurn',
    label: 'Time budget',
    value: budget > 0 ? 1 - Math.min(1, burn) : NEUTRAL,
    detail:
      budget > 0
        ? `${hours(input.trackedMinutesTotal)} of ${hours(budget)} used (${String(Math.round(burn * 100))}%)`
        : 'No budget set',
    present: budget > 0,
  };

  // 3. Activity recency: fades from 1 today to 0 at 14 days.
  const daysSince = input.lastActivityAt
    ? Math.max(0, Math.floor((now.getTime() - input.lastActivityAt.getTime()) / DAY_MS))
    : null;
  const activity: Part = {
    key: 'activityRecency',
    label: 'Activity',
    value: daysSince === null ? NEUTRAL : Math.max(0, 1 - daysSince / ACTIVITY_DAYS),
    detail:
      daysSince === null
        ? 'No activity yet'
        : daysSince === 0
          ? 'Active today'
          : `Last activity ${plural(daysSince, 'day')} ago`,
    present: daysSince !== null,
  };

  // 4. Velocity: last 14 days against the 14 before (+1, so one task isn't "infinite growth").
  const last = input.completedLast14d;
  const prior = input.completedPrior14d;
  const velocity: Part = {
    key: 'taskVelocity',
    label: 'Velocity',
    value: last + prior === 0 ? NEUTRAL : Math.min(1, last / (prior + 1)),
    detail:
      last + prior === 0
        ? 'Nothing completed in the last 28 days'
        : `${String(last)} completed in the last 14 days, ${String(prior)} in the 14 before`,
    present: last + prior > 0,
  };

  // 5. Overdue: open tasks past their due date.
  const open = input.openTasks.length;
  const overdue = input.openTasks.filter((t) => t.dueAt !== null && t.dueAt < now).length;
  const overdueRatio: Part = {
    key: 'overdueRatio',
    label: 'Overdue',
    value: open === 0 ? NEUTRAL : 1 - overdue / open,
    detail:
      open === 0
        ? 'No open tasks'
        : overdue === 0
          ? `None of ${plural(open, 'open task')} overdue`
          : `${String(overdue)} of ${plural(open, 'open task')} overdue`,
    present: open > 0,
  };

  // 6. Commits in the last 14 days, 5 or more = 1. Only with a linked repo.
  const commits: Part = {
    key: 'commitFrequency',
    label: 'Commits',
    value: input.hasGithubRepo ? Math.min(1, input.commitsLast14d / COMMIT_TARGET) : 0,
    detail: input.hasGithubRepo
      ? `${plural(input.commitsLast14d, 'commit')} in the last 14 days`
      : 'No GitHub repo linked',
    present: input.hasGithubRepo,
  };

  const parts = [deadline, timeBudget, activity, velocity, overdueRatio, commits];
  const counted = (p: Part) => p.key !== 'commitFrequency' || input.hasGithubRepo;
  const total = parts.reduce((sum, p) => sum + (counted(p) ? HEALTH_WEIGHTS[p.key] : 0), 0);
  const weightOf = (p: Part) => (counted(p) ? HEALTH_WEIGHTS[p.key] / total : 0);

  const exact = parts.reduce((sum, p) => sum + p.value * weightOf(p), 0);
  const score = Math.max(0, Math.min(100, Math.round(exact * 100)));

  const components: HealthComponent[] = parts.map((p) => ({
    key: p.key,
    label: p.label,
    value: round(p.value, 2),
    weight: round(weightOf(p), 3),
    contribution: round(p.value * weightOf(p), 4),
    detail: p.detail,
    present: p.present,
  }));

  return {
    projectId: input.projectId,
    score,
    scoreLabel: healthLabel(score),
    components,
    computedAt: now.toISOString(),
  };
}

function round(n: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}
