'use client';

import { Copy, Download } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';

/** The codes, shown this once, with ways to keep them. */
export function BackupCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      toast.success('Backup codes copied');
    } catch {
      toast.error('Couldn’t copy. Download them instead.');
    }
  }

  function download() {
    const text = `Raoly backup codes\nEach one works once, if you can’t get to your phone.\n\n${codes.join('\n')}\n`;
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'raoly-backup-codes.txt';
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col gap-5">
      <ul
        aria-label="Backup codes"
        className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-control border border-border-strong bg-canvas p-4 font-mono text-sm"
      >
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => void copy()}>
          <Copy strokeWidth={1.6} aria-hidden />
          Copy
        </Button>
        <Button variant="secondary" onClick={download}>
          <Download strokeWidth={1.6} aria-hidden />
          Download
        </Button>
        <span className="flex-1" />
        <Button onClick={onDone}>I’ve saved them</Button>
      </div>
    </div>
  );
}
