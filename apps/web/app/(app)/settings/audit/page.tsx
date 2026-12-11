/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   h1 Audit log
 *     h2 one per day ("Mon, 7 Dec"), or "Nothing yet"
 */

import { ChevronLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';

import { AuditLog } from '@/components/audit/audit-log';
import { AuditLogSkeleton } from '@/components/audit/audit-log-skeleton';
import { PageHeader } from '@/components/page-header';

export const metadata: Metadata = { title: 'Audit log' };

/**
 * Every change to your tasks, projects, dependencies, time blocks and time
 * entries, newest first. Filters live in the URL
 * (?entity=&action=&from=YYYY-MM-DD&to=YYYY-MM-DD&page=).
 */
export default function AuditLogPage() {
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
          title="Audit log"
          description="Every change to your tasks, projects and time, kept for good. Nothing is silent."
        />
      </div>
      <Suspense fallback={<AuditLogSkeleton />}>
        <AuditLog />
      </Suspense>
    </>
  );
}
