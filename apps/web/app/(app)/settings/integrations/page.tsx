/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   h1 Integrations
 *     h2 Google account
 *       h3 Google Calendar, Google Tasks, Gmail, Google Drive
 *     h2 GitHub
 */

import { ChevronLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';

import { GithubIntegrationCard } from '@/components/github/github-integration-card';
import { GoogleIntegration } from '@/components/integrations/google-integration';
import { PageHeader } from '@/components/page-header';

export const metadata: Metadata = { title: 'Integrations' };

/**
 * docs/design Settings.html → Integrations. Google returns here after the
 * consent screen (?connected=1 or ?error=…). GitHub has its own card: a
 * personal access token, no redirect.
 */
export default function IntegrationsPage() {
  return (
    <>
      <div className="flex flex-col gap-2">
        <Link
          href="/settings"
          className="inline-flex w-fit items-center gap-1 rounded-control text-sm text-ink-muted transition-colors duration-160 ease-raoly outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronLeft className="size-4" strokeWidth={1.6} aria-hidden />
          Settings
        </Link>
        <PageHeader
          title="Integrations"
          description="Google apps use one consent screen: connect once and each service uses the access you granted. GitHub uses a personal access token."
        />
      </div>
      <Suspense>
        <GoogleIntegration />
      </Suspense>
      <div className="grid gap-4 md:grid-cols-2">
        <GithubIntegrationCard />
      </div>
    </>
  );
}
