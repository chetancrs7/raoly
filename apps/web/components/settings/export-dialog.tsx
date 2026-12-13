'use client';

import { endOfDay, parseISO, startOfDay } from 'date-fns';
import { Download } from 'lucide-react';
import { useId, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { env } from '@/lib/env';

interface Options {
  /** yyyy-MM-dd from the date inputs, '' for open-ended. */
  from: string;
  to: string;
  audit: boolean;
  embeddings: boolean;
}

const DEFAULTS: Options = { from: '', to: '', audit: true, embeddings: false };

/** GET /export with the options; whole local days, like the audit log's range. */
function exportUrl(o: Options): string {
  const params = new URLSearchParams();
  if (o.from) params.set('dateFrom', startOfDay(parseISO(o.from)).toISOString());
  if (o.to) params.set('dateTo', endOfDay(parseISO(o.to)).toISOString());
  if (!o.audit) params.set('includeAudit', 'false');
  if (o.embeddings) params.set('includeEmbeddings', 'true');
  const qs = params.toString();
  return `${env.NEXT_PUBLIC_API_URL}/export${qs ? `?${qs}` : ''}`;
}

/**
 * The JSON export's options, then the download. A plain link to the API
 * (like the audit log's CSV): the session cookie goes along, the browser
 * streams the ZIP straight to disk and shows its own progress, and the
 * API's Content-Disposition names it pm-export-YYYY-MM-DD.zip.
 */
export function ExportDialog({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [o, setO] = useState<Options>(DEFAULTS);
  const ids = { from: useId(), to: useId(), audit: useId(), embeddings: useId(), error: useId() };
  const backwards = o.from !== '' && o.to !== '' && o.to < o.from;

  function download() {
    const link = document.createElement('a');
    link.href = exportUrl(o);
    link.download = '';
    document.body.append(link);
    link.click();
    link.remove();
    toast.success('Export started', { description: 'The ZIP is in your downloads.' });
    setOpen(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setO(DEFAULTS);
      }}
    >
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Export your data</DialogTitle>
          <DialogDescription>
            Projects, tasks, time, comments, chats and settings as JSON files in a ZIP, with a
            README. Tokens and passwords are never included.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!backwards) download();
          }}
          className="flex flex-col gap-6"
        >
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-2 gap-3">
              <Field>
                <FieldLabel htmlFor={ids.from}>From</FieldLabel>
                <Input
                  id={ids.from}
                  type="date"
                  value={o.from}
                  max={o.to || undefined}
                  aria-describedby={backwards ? ids.error : undefined}
                  onChange={(e) => {
                    setO({ ...o, from: e.target.value });
                  }}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor={ids.to}>To</FieldLabel>
                <Input
                  id={ids.to}
                  type="date"
                  value={o.to}
                  min={o.from || undefined}
                  aria-invalid={backwards || undefined}
                  aria-describedby={backwards ? ids.error : undefined}
                  onChange={(e) => {
                    setO({ ...o, to: e.target.value });
                  }}
                />
              </Field>
            </div>
            {backwards ? (
              <FieldError id={ids.error}>The end date is before the start date.</FieldError>
            ) : (
              <p className="text-xs text-ink-faint">
                Optional. Leave both empty to export everything.
              </p>
            )}
          </div>

          <div className="flex flex-col">
            <div className="flex items-center gap-3 border-t border-divider py-3">
              <label htmlFor={ids.audit} className="flex-1 cursor-pointer">
                <span className="block text-sm">Include audit log</span>
                <span className="block text-xs text-ink-faint">
                  Every change to your entries, tasks and projects
                </span>
              </label>
              <Switch
                id={ids.audit}
                checked={o.audit}
                onCheckedChange={(audit) => {
                  setO({ ...o, audit });
                }}
              />
            </div>
            <div className="flex items-center gap-3 border-t border-divider pt-3">
              <label htmlFor={ids.embeddings} className="flex-1 cursor-pointer">
                <span className="block text-sm">Include search embeddings</span>
                <span className="block text-xs text-ink-faint">
                  Large and only useful to rebuild search elsewhere
                </span>
              </label>
              <Switch
                id={ids.embeddings}
                checked={o.embeddings}
                onCheckedChange={(embeddings) => {
                  setO({ ...o, embeddings });
                }}
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={backwards}>
              <Download strokeWidth={1.6} aria-hidden />
              Download ZIP
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
