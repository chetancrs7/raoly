import { Download } from 'lucide-react';

import { Button } from '@/components/ui/button';

import { ExportDialog } from './export-dialog';

/**
 * Settings.html "Data & backups". The JSON export only, for now: the design's
 * CSV and Markdown formats, Drive backups and demo mode don't exist yet, so
 * they aren't shown.
 */
export function DataExportCard() {
  return (
    <section className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5">
      <div>
        <h2 className="font-display text-base font-medium">Data &amp; backups</h2>
        <p className="mt-1 text-[13px] text-ink-muted">
          Export everything — projects, tasks, time entries, audit log.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <ExportDialog>
          <Button variant="secondary">
            <Download strokeWidth={1.6} aria-hidden />
            Export JSON
          </Button>
        </ExportDialog>
      </div>
    </section>
  );
}
