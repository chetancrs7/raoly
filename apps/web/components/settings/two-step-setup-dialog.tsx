'use client';

import { Copy, Loader2 } from 'lucide-react';
import { type SubmitEvent, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { CODE_LENGTH, CodeInput } from '@/components/auth/code-input';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { twoStep } from '@/lib/auth-client';
import { twoStepErrorMessage } from '@/lib/two-step-client';

import { BackupCodes } from './backup-codes';

interface Setup {
  uri: string;
  /** The same secret, for typing in: groups of four. */
  key: string;
  backupCodes: string[];
  /** The QR code as an SVG path, one unit per square. */
  qr: { size: number; path: string };
}

async function startSetup(): Promise<Setup> {
  const [{ data, error }, { encode }] = await Promise.all([twoStep.start(), import('uqr')]);
  if (error) throw new Error('Couldn’t start. Try again.');
  const { size, data: rows } = encode(data.totpURI, { border: 4 });
  const path = rows
    .flatMap((row, y) => row.map((dark, x) => (dark ? `M${String(x)} ${String(y)}h1v1h-1z` : '')))
    .join('');
  const secret = new URL(data.totpURI).searchParams.get('secret') ?? '';
  return {
    uri: data.totpURI,
    key: secret.replace(/=+$/, '').replace(/(.{4})(?=.)/g, '$1 '),
    backupCodes: data.backupCodes,
    qr: { size, path },
  };
}

/** Scan, enter the first code (which turns it on), save the backup codes. */
export function TwoStepSetupDialog({ onClose }: { onClose: () => void }) {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [failed, setFailed] = useState(false);
  const [on, setOn] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const started = useRef(false);

  useEffect(() => {
    // Once: each start replaces the secret, and Strict Mode runs effects twice.
    if (started.current) return;
    started.current = true;
    startSetup().then(setSetup, () => {
      setFailed(true);
    });
  }, []);

  async function confirm(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (code.length < CODE_LENGTH || busy) return;
    setBusy(true);
    const { error: err } = await twoStep.confirm(code);
    setBusy(false);
    if (err) {
      setError(twoStepErrorMessage(err));
      setCode('');
      input.current?.focus();
      return;
    }
    setOn(true);
    toast.success('Two-step sign-in is on');
  }

  async function copyKey() {
    if (!setup) return;
    try {
      await navigator.clipboard.writeText(setup.key.replaceAll(' ', ''));
      toast.success('Setup key copied');
    } catch {
      toast.error('Couldn’t copy. Type the key instead.');
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
        // The backup codes are shown once: only the button closes them.
        showCloseButton={!on}
        onInteractOutside={(e) => {
          e.preventDefault();
        }}
        onEscapeKeyDown={(e) => {
          if (on) e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>{on ? 'Save your backup codes' : 'Add Raoly to your phone'}</DialogTitle>
          <DialogDescription>
            {on
              ? 'If you lose your phone, one of these gets you in instead of the code. Each works once, and they aren’t shown again.'
              : 'Point your iPhone’s camera at this and choose Passwords. Other authenticator apps can scan it too.'}
          </DialogDescription>
        </DialogHeader>

        {on && setup ? (
          <BackupCodes codes={setup.backupCodes} onDone={onClose} />
        ) : failed ? (
          <p role="alert" className="text-sm text-coral">
            Couldn’t start. Close this and try again.
          </p>
        ) : (
          <form noValidate onSubmit={(e) => void confirm(e)} className="flex flex-col gap-5">
            {setup ? (
              <>
                <svg
                  role="img"
                  aria-label="QR code with the setup key"
                  viewBox={`0 0 ${String(setup.qr.size)} ${String(setup.qr.size)}`}
                  shapeRendering="crispEdges"
                  className="mx-auto size-52 rounded-control bg-white text-black"
                >
                  <path d={setup.qr.path} fill="currentColor" />
                </svg>
                <div className="flex flex-col gap-2">
                  <p className="text-[13px] text-ink-muted">
                    Can’t scan it?{' '}
                    <a
                      href={setup.uri}
                      className="rounded-sm font-medium text-ink underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      Open it on this device
                    </a>{' '}
                    or enter this key in the app.
                  </p>
                  <div className="flex items-center gap-2 rounded-control border border-border-strong bg-canvas py-2 pr-2 pl-4">
                    <code data-testid="setup-key" className="min-w-0 flex-1 text-xs break-words">
                      {setup.key}
                    </code>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Copy setup key"
                      onClick={() => void copyKey()}
                    >
                      <Copy strokeWidth={1.6} aria-hidden />
                    </Button>
                  </div>
                </div>
              </>
            ) : (
              <Skeleton className="mx-auto size-52 rounded-control" />
            )}
            <div className="flex flex-col gap-2">
              <p className="text-sm font-medium">Then enter the code it shows</p>
              <CodeInput
                ref={input}
                value={code}
                invalid={error !== null}
                describedBy={error ? 'two-step-error' : undefined}
                onChange={(next) => {
                  setCode(next);
                  setError(null);
                }}
              />
              {error && (
                <p id="two-step-error" role="alert" className="text-[13px] text-coral">
                  {error}
                </p>
              )}
            </div>
            <Button type="submit" disabled={!setup || code.length < CODE_LENGTH || busy}>
              {busy && <Loader2 className="animate-spin" aria-hidden />}
              Turn on
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
