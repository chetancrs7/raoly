import { ChevronLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';

import { AuditLog } from '@/components/audit/audit-log';
import { AuditLogSkeleton } from '@/components/audit/audit-log-skeleton';
import { PageHeader } from '@/components/page-header';

export const metadata: Metadata = { title: 'Audit log' };

/**
 * Every create, edit and delete of a time entry, newest first. Filters live
 * in the URL (?action=&from=YYYY-MM-DD&to=YYYY-MM-DD&page=).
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
          description="Every change to your time entries, kept for good. Nothing is silent."
        />
      </div>
      <Suspense fallback={<AuditLogSkeleton />}>
        <AuditLog />
      </Suspense>
    </>
  );
}
