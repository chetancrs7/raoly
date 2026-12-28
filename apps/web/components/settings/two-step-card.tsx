'use client';

import { Smartphone } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

import { TwoStepCodeDialog } from './two-step-code-dialog';
import { TwoStepSetupDialog } from './two-step-setup-dialog';

/** Turns two-step sign-in on and off, and replaces the backup codes. */
export function TwoStepCard({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState<'setup' | 'backup' | 'off' | null>(null);

  function close() {
    setOpen(null);
    // The page reads the state from the session on the server.
    router.refresh();
  }

  return (
    <section className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5">
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="flex size-10 shrink-0 items-center justify-center rounded-control bg-raised text-ink-muted"
        >
          <Smartphone className="size-5" strokeWidth={1.6} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-base font-medium">Authenticator app</h2>
          <p className="text-[13px] text-ink-muted">
            The Passwords app on iPhone, or any other authenticator app.
          </p>
        </div>
        <Badge variant={enabled ? 'mint' : 'default'}>{enabled ? 'On' : 'Off'}</Badge>
      </div>
      <p className="text-[13px] leading-[19px] text-ink-soft">
        {enabled
          ? 'Signing in asks for the 6-digit code your phone shows for Raoly. If you lose the phone, use a backup code.'
          : 'Your phone makes a new 6-digit code every 30 seconds, even offline. With this on, getting into your Google account isn’t enough to get into Raoly.'}
      </p>
      <div className="flex flex-wrap gap-2">
        {enabled ? (
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setOpen('backup');
              }}
            >
              New backup codes
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setOpen('off');
              }}
            >
              Turn off
            </Button>
          </>
        ) : (
          <Button
            onClick={() => {
              setOpen('setup');
            }}
          >
            Turn on
          </Button>
        )}
      </div>

      {open === 'setup' && <TwoStepSetupDialog onClose={close} />}
      {(open === 'backup' || open === 'off') && <TwoStepCodeDialog action={open} onClose={close} />}
    </section>
  );
}
