/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   (project panel: h2 Projects, in its own <aside>)
 *   h1 GitHub
 *     h2 Contributions across projects, Activity
 */

import type { Metadata } from 'next';

import { GithubOverview } from '@/components/github/github-overview';

export const metadata: Metadata = { title: 'GitHub' };

/** docs/design GitHub.html: linked repos, weekly contributions, activity. */
export default function GitHubPage() {
  return <GithubOverview />;
}
