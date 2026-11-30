import { faker } from '@faker-js/faker';
import { eq } from 'drizzle-orm';

import { db, queryClient } from '../client';
import {
  githubCommits,
  projectHealthSnapshots,
  projectRepos,
  projects,
  tasks,
  timeEntries,
  user,
} from '../schema';
import {
  COMMIT_MESSAGES,
  DEMO_USER,
  PROJECTS,
  REPOS,
  TASKS,
  TIME_ENTRY_DESCRIPTIONS,
} from './fixtures';
import { daysAgo, initFaker, minutesLater, pick, pickN } from './helpers';

async function clearExisting() {
  // Deleting the demo user cascades to everything it owns: every user FK is
  // ON DELETE CASCADE, and repos, commits and snapshots cascade from projects.
  // Data belonging to other users is never touched.
  await db.delete(user).where(eq(user.id, DEMO_USER.id));
}

async function seedUser() {
  await db.insert(user).values({
    id: DEMO_USER.id,
    name: DEMO_USER.name,
    email: DEMO_USER.email,
    emailVerified: DEMO_USER.emailVerified,
    image: DEMO_USER.image,
    phoneNumber: DEMO_USER.phoneNumber,
    phoneNumberVerified: DEMO_USER.phoneNumberVerified,
    createdAt: daysAgo(30),
    updatedAt: daysAgo(0),
  });
}

async function seedProjects() {
  await db.insert(projects).values(
    PROJECTS.map((p) => ({
      id: p.id,
      userId: DEMO_USER.id,
      name: p.name,
      description: p.description,
      status: p.status,
      color: p.color,
      budgetMinutes: p.budgetMinutes,
      createdAt: p.createdAt,
      updatedAt: p.createdAt,
    })),
  );
}

async function seedProjectRepos() {
  await db.insert(projectRepos).values(
    REPOS.map((r) => ({
      id: r.id,
      projectId: r.projectId,
      githubRepoId: r.githubRepoId,
      fullName: r.fullName,
      createdAt: daysAgo(20),
    })),
  );
}

async function seedTasks() {
  // Parents first: the subtask's FK needs its parent row to exist.
  const ordered = [...TASKS].sort(
    (a, b) => Number(a.parentTaskId !== undefined) - Number(b.parentTaskId !== undefined),
  );
  await db.insert(tasks).values(
    ordered.map((t) => ({
      id: t.id,
      projectId: t.projectId,
      userId: DEMO_USER.id,
      parentTaskId: t.parentTaskId ?? null,
      title: t.title,
      description: t.description,
      status: t.status,
      priority: t.priority,
      estimatedMinutes: t.estimatedMinutes,
      dueAt: t.dueAt,
      completedAt: t.completedAt,
      tags: [...t.tags],
      createdAt: daysAgo(20),
      updatedAt: daysAgo(0),
    })),
  );
}

async function seedTimeEntries(): Promise<number> {
  // Two weeks of weekday entries, 2–4 per day, mixed manual / timer / pomodoro.
  const entries: (typeof timeEntries.$inferInsert)[] = [];
  const projectsByWeight = [PROJECTS[1], PROJECTS[1], PROJECTS[0], PROJECTS[2]]; // PM platform weighted 2x

  for (let day = 13; day >= 0; day--) {
    const date = daysAgo(day);
    const dow = date.getUTCDay();
    if (dow === 0 || dow === 6) continue; // skip weekends — realism

    const entriesToday = faker.number.int({ min: 2, max: 4 });
    let cursor = daysAgo(day, 9);

    for (let i = 0; i < entriesToday; i++) {
      const project = pick(projectsByWeight);
      const start = cursor;
      const duration = faker.helpers.arrayElement([25, 45, 60, 90, 120]);
      const end = minutesLater(start, duration);
      cursor = minutesLater(end, faker.number.int({ min: 10, max: 45 }));

      const source = faker.helpers.weightedArrayElement([
        { value: 'timer' as const, weight: 5 },
        { value: 'manual' as const, weight: 3 },
        { value: 'pomodoro' as const, weight: 2 },
      ]);

      entries.push({
        id: faker.string.uuid(),
        userId: DEMO_USER.id,
        projectId: project.id,
        taskId: null, // task linkage stays sparse for now
        description: pick(TIME_ENTRY_DESCRIPTIONS),
        startedAt: start,
        endedAt: end,
        durationMinutes: duration,
        isBillable: project.id !== PROJECTS[2].id, // reading is non-billable
        isPomodoro: source === 'pomodoro',
        source,
        createdAt: start,
        updatedAt: start,
      });
    }
  }
  await db.insert(timeEntries).values(entries);
  return entries.length;
}

async function seedGithubCommits(): Promise<number> {
  const commits: (typeof githubCommits.$inferInsert)[] = [];
  for (const repo of REPOS) {
    const count = faker.number.int({ min: 4, max: 8 });
    for (const message of pickN(COMMIT_MESSAGES, count)) {
      const committedAt = daysAgo(
        faker.number.int({ min: 1, max: 14 }),
        faker.number.int({ min: 9, max: 19 }),
        faker.number.int({ min: 0, max: 59 }),
      );
      commits.push({
        id: faker.string.uuid(),
        repoId: repo.id,
        sha: faker.git.commitSha(),
        message,
        authorName: DEMO_USER.name,
        authorEmail: DEMO_USER.email,
        committedAt,
        additions: faker.number.int({ min: 3, max: 240 }),
        deletions: faker.number.int({ min: 0, max: 80 }),
        raw: { seed: true },
        createdAt: committedAt,
      });
    }
  }
  await db.insert(githubCommits).values(commits);
  return commits.length;
}

async function seedHealthSnapshots(): Promise<number> {
  // 11 daily snapshots per project (days 10..0) — gives the trend chart something.
  const snapshots: (typeof projectHealthSnapshots.$inferInsert)[] = [];
  for (const project of PROJECTS) {
    let score = faker.number.int({ min: 55, max: 75 });
    for (let day = 10; day >= 0; day--) {
      score = Math.max(20, Math.min(95, score + faker.number.int({ min: -6, max: 6 })));
      snapshots.push({
        id: faker.string.uuid(),
        projectId: project.id,
        score,
        components: {
          deadlineAdherence: faker.number.float({ min: 0.5, max: 1, fractionDigits: 2 }),
          timeBudgetBurn: faker.number.float({ min: 0.4, max: 1, fractionDigits: 2 }),
          activityRecency: faker.number.float({ min: 0.3, max: 1, fractionDigits: 2 }),
          taskVelocity: faker.number.float({ min: 0.4, max: 1, fractionDigits: 2 }),
          overdueRatio: faker.number.float({ min: 0.5, max: 1, fractionDigits: 2 }),
          commitFrequency: faker.number.float({ min: 0.3, max: 1, fractionDigits: 2 }),
        },
        snapshotAt: daysAgo(day),
      });
    }
  }
  await db.insert(projectHealthSnapshots).values(snapshots);
  return snapshots.length;
}

async function main() {
  initFaker();
  const t0 = Date.now();
  console.log('🌱 Seeding…');

  await clearExisting();
  console.log('  ✓ cleared previous demo data');

  await seedUser();
  console.log('  ✓ 1 user');

  await seedProjects();
  console.log(`  ✓ ${PROJECTS.length} projects`);

  await seedProjectRepos();
  console.log(`  ✓ ${REPOS.length} project repos`);

  await seedTasks();
  console.log(`  ✓ ${TASKS.length} tasks`);

  console.log(`  ✓ ${await seedTimeEntries()} time entries`);
  console.log(`  ✓ ${await seedGithubCommits()} github commits`);
  console.log(`  ✓ ${await seedHealthSnapshots()} health snapshots`);

  console.log(`✅ Seeded in ${Date.now() - t0}ms`);
  console.log(`   Demo user: ${DEMO_USER.email} (login wired in Branch 9)`);
}

main()
  .then(async () => {
    await queryClient.end();
    process.exit(0);
  })
  .catch((err: unknown) => {
    console.error('❌ Seed failed:', err);
    process.exit(1);
  });
