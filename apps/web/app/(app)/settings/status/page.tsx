/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   h1 System status
 *     h2 the overall state, Services, Background jobs, Integrations, AI, Logs
 */

import { ChevronLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { PageHeader } from '@/components/page-header';
import { StatusView } from '@/components/settings/status-view';

export const metadata: Metadata = { title: 'System status' };

/** What the API sees: Postgres and Redis, background jobs, integrations, AI. */
export default function StatusPage() {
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
          title="System status"
          description="Is everything healthy? Here’s what the app sees, right now."
        />
      </div>
      <div className="max-w-2xl">
        <StatusView />
      </div>
    </>
  );
}
