import { daysAgo, daysFromNow } from './helpers';

// Plain data only — no DB calls in this file. Reviewable in isolation and
// reusable in tests later.

// ─── Demo user ──────────────────────────────────────────────────────────────
// The email must match what Branch 9 will use when wiring BetterAuth so the
// demo account is the one you sign into.
export const DEMO_USER = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Demo User',
  email: 'demo@pm.local',
  emailVerified: true,
  image: null as string | null,
  phoneNumber: null as string | null,
  phoneNumberVerified: false,
};

// ─── Projects ───────────────────────────────────────────────────────────────
export const PROJECTS = [
  {
    id: '10000000-0000-4000-8000-000000000001',
    name: 'Personal Website Redesign',
    description: 'Rebuild portfolio site with Next.js 15, Motion, and shadcn/ui.',
    status: 'active' as const,
    color: '#6366f1',
    budgetMinutes: 40 * 60, // 40h
    createdAt: daysAgo(28),
  },
  {
    id: '10000000-0000-4000-8000-000000000002',
    name: 'PM Platform MVP',
    description: 'The app you are building. Recursive but useful for demo data.',
    status: 'active' as const,
    color: '#10b981',
    budgetMinutes: 120 * 60, // 120h
    createdAt: daysAgo(21),
  },
  {
    id: '10000000-0000-4000-8000-000000000003',
    name: 'Reading & Learning Q4',
    description: 'Books, courses, side experiments. Non-billable.',
    status: 'active' as const,
    color: '#f59e0b',
    budgetMinutes: 30 * 60, // 30h
    createdAt: daysAgo(14),
  },
] as const;

// ─── Tasks ──────────────────────────────────────────────────────────────────
// 15 tasks across all statuses. Some overdue (dueAt < now, status != done),
// some completed on time, one completed late, some in progress. This is what
// makes the dashboard and health score interesting.
export const TASKS = [
  // Personal Website Redesign
  {
    id: '20000000-0000-4000-8000-000000000001',
    projectId: PROJECTS[0].id,
    title: 'Design new landing hero',
    description: 'Hero section with animated gradient + primary CTA.',
    status: 'done' as const,
    priority: 'high' as const,
    estimatedMinutes: 240,
    dueAt: daysAgo(14, 18),
    completedAt: daysAgo(15, 16),
    tags: ['design', 'ui'],
  },
  {
    id: '20000000-0000-4000-8000-000000000002',
    projectId: PROJECTS[0].id,
    title: 'Wire up Motion page transitions',
    description: 'Shared layout transitions for route changes.',
    status: 'in_progress' as const,
    priority: 'medium' as const,
    estimatedMinutes: 180,
    dueAt: daysFromNow(3),
    completedAt: null,
    tags: ['ui', 'motion'],
  },
  {
    id: '20000000-0000-4000-8000-000000000003',
    projectId: PROJECTS[0].id,
    title: 'Write case study for 2023 project',
    description: 'Long-form markdown. 800–1200 words. Include screenshots.',
    status: 'todo' as const,
    priority: 'low' as const,
    estimatedMinutes: 300,
    dueAt: daysFromNow(10),
    completedAt: null,
    tags: ['content'],
  },
  {
    id: '20000000-0000-4000-8000-000000000004',
    projectId: PROJECTS[0].id,
    title: 'Fix mobile nav overflow on iOS Safari',
    description: 'Reported 2026-10-28. Nav breaks at 375px viewport.',
    status: 'blocked' as const,
    priority: 'urgent' as const,
    estimatedMinutes: 90,
    dueAt: daysAgo(2, 18),
    completedAt: null,
    tags: ['bug', 'mobile'],
  },
  {
    id: '20000000-0000-4000-8000-00000000000f',
    projectId: PROJECTS[0].id,
    title: 'Set up Vercel preview deployments',
    description: 'Preview URL per PR, protected by password.',
    status: 'done' as const,
    priority: 'medium' as const,
    estimatedMinutes: 60,
    dueAt: daysAgo(10, 18),
    completedAt: daysAgo(9, 11), // completed a day late
    tags: ['devops'],
  },

  // PM Platform MVP
  {
    id: '20000000-0000-4000-8000-000000000005',
    projectId: PROJECTS[1].id,
    title: 'Time entry CRUD API',
    description: 'Create, list, edit, delete. Audit log on edit/delete.',
    status: 'done' as const,
    priority: 'high' as const,
    estimatedMinutes: 360,
    dueAt: daysAgo(7, 18),
    completedAt: daysAgo(8, 15),
    tags: ['backend', 'api'],
  },
  {
    id: '20000000-0000-4000-8000-000000000006',
    projectId: PROJECTS[1].id,
    title: 'Timer start/stop with Redis state',
    description: 'Single active timer per user, reconcile on reconnect.',
    status: 'in_progress' as const,
    priority: 'high' as const,
    estimatedMinutes: 240,
    dueAt: daysFromNow(1),
    completedAt: null,
    tags: ['backend', 'redis'],
  },
  {
    id: '20000000-0000-4000-8000-000000000007',
    projectId: PROJECTS[1].id,
    title: 'Dashboard time-per-project chart',
    description: 'Recharts bar chart. Two-week rolling window.',
    status: 'todo' as const,
    priority: 'medium' as const,
    estimatedMinutes: 180,
    dueAt: daysFromNow(6),
    completedAt: null,
    tags: ['frontend', 'charts'],
  },
  {
    id: '20000000-0000-4000-8000-000000000008',
    projectId: PROJECTS[1].id,
    title: 'Google Tasks one-way sync',
    description: 'Push approved tasks. Store google_task_id.',
    status: 'todo' as const,
    priority: 'medium' as const,
    estimatedMinutes: 300,
    dueAt: daysAgo(1, 18), // overdue
    completedAt: null,
    tags: ['integration', 'google'],
  },
  {
    id: '20000000-0000-4000-8000-000000000009',
    projectId: PROJECTS[1].id,
    title: 'Weekly digest email template',
    description: 'Plain HTML. No AI. Numbers + overdue + upcoming.',
    status: 'todo' as const,
    priority: 'low' as const,
    estimatedMinutes: 120,
    dueAt: daysFromNow(12),
    completedAt: null,
    tags: ['integration', 'gmail'],
  },
  {
    id: '20000000-0000-4000-8000-00000000000a',
    projectId: PROJECTS[1].id,
    title: 'Subtasks under timer task',
    description: 'Verify subtask cascade delete works.',
    parentTaskId: '20000000-0000-4000-8000-000000000006',
    status: 'todo' as const,
    priority: 'low' as const,
    estimatedMinutes: 60,
    dueAt: daysFromNow(2),
    completedAt: null,
    tags: ['test'],
  },

  // Reading & Learning Q4
  {
    id: '20000000-0000-4000-8000-00000000000b',
    projectId: PROJECTS[2].id,
    title: 'Finish "Designing Data-Intensive Applications" ch. 5–7',
    description: 'Replication, partitioning, transactions.',
    status: 'in_progress' as const,
    priority: 'medium' as const,
    estimatedMinutes: 300,
    dueAt: daysFromNow(8),
    completedAt: null,
    tags: ['reading', 'distributed-systems'],
  },
  {
    id: '20000000-0000-4000-8000-00000000000c',
    projectId: PROJECTS[2].id,
    title: 'Complete pgvector tutorial',
    description: 'End-to-end: embed docs, store vectors, kNN query.',
    status: 'done' as const,
    priority: 'medium' as const,
    estimatedMinutes: 180,
    dueAt: daysAgo(3, 18),
    completedAt: daysAgo(4, 20),
    tags: ['reading', 'pgvector'],
  },
  {
    id: '20000000-0000-4000-8000-00000000000d',
    projectId: PROJECTS[2].id,
    title: 'Write notes on Event Sourcing patterns',
    description: 'Compare to CRUD + audit log approach used here.',
    status: 'todo' as const,
    priority: 'low' as const,
    estimatedMinutes: 120,
    dueAt: daysFromNow(14),
    completedAt: null,
    tags: ['reading'],
  },
  {
    id: '20000000-0000-4000-8000-00000000000e',
    projectId: PROJECTS[2].id,
    title: 'Try Effect-TS on a toy project',
    description: 'Decide if worth adopting for the API layer.',
    status: 'cancelled' as const,
    priority: 'low' as const,
    estimatedMinutes: 240,
    dueAt: daysAgo(5, 18),
    completedAt: null,
    tags: ['experiment'],
  },
];

// ─── Time entries ───────────────────────────────────────────────────────────
// Description strings are what will render in the UI — they should feel real.
export const TIME_ENTRY_DESCRIPTIONS = [
  'Refactored auth middleware',
  'Fixed layout overflow on mobile',
  'Wrote case study draft',
  'Paired on timer Redis state',
  'Reviewed PR #42',
  'Debugged stale timer on reconnect',
  'Set up BullMQ worker skeleton',
  'Wrote Zod schemas for time entries',
  'Reading DDIA ch. 5',
  'Design iterations on hero animation',
  'Migrated from pg to postgres.js',
  'Tuned pgvector HNSW parameters',
  'Added health-check endpoint',
  'Fixed flaky test in CI',
  'Updated OpenAPI spec',
  'Wrote seed fixtures (meta!)',
] as const;

// ─── GitHub repos & commits ────────────────────────────────────────────────
export const REPOS = [
  {
    id: '30000000-0000-4000-8000-000000000001',
    projectId: PROJECTS[0].id,
    githubRepoId: '1000001',
    fullName: 'demo-user/personal-website',
  },
  {
    id: '30000000-0000-4000-8000-000000000002',
    projectId: PROJECTS[1].id,
    githubRepoId: '1000002',
    fullName: 'demo-user/pm-platform',
  },
] as const;

export const COMMIT_MESSAGES = [
  'feat: add landing hero with motion',
  'fix: nav overflow on iOS Safari',
  'chore: bump deps',
  'feat: timer start/stop endpoints',
  'refactor: extract env parsing',
  'test: add audit log coverage',
  'fix: drizzle self-ref cast',
  'ci: cache .turbo between runs',
  'docs: update README quickstart',
] as const;
