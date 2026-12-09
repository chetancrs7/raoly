'use client';

import { endOfDay, startOfDay } from 'date-fns';
import { Download } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { env } from '@/lib/env';

import { useAuditFilters } from './audit-log-filters';

/**
 * Downloads the log as CSV with the filters on screen (entity, action,
 * dates; not the page). A plain link: the session cookie goes along, and
 * the API's Content-Disposition names the file audit-YYYY-MM-DD.csv. At most
 * 10,000 rows, newest first.
 */
export function AuditExportButton({ className }: { className?: string }) {
  const f = useAuditFilters();
  const params = new URLSearchParams();
  if (f.entity) params.set('entity', f.entity);
  if (f.action) params.set('action', f.action);
  if (f.range) {
    params.set('from', startOfDay(f.range.from).toISOString());
    params.set('to', endOfDay(f.range.to).toISOString());
  }
  const qs = params.toString();
  const href = `${env.NEXT_PUBLIC_API_URL}/audit-log/export.csv${qs ? `?${qs}` : ''}`;

  return (
    <Button variant="secondary" asChild className={className}>
      <a href={href} download>
        <Download strokeWidth={1.6} aria-hidden />
        Export CSV
      </a>
    </Button>
  );
}
