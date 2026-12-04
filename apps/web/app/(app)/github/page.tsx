import type { Metadata } from 'next';

import { GithubOverview } from '@/components/github/github-overview';

export const metadata: Metadata = { title: 'GitHub' };

/** docs/design GitHub.html: linked repos, weekly contributions, activity. */
export default function GitHubPage() {
  return <GithubOverview />;
}
