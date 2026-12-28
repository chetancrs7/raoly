'use client';

import { CircleAlert, Clock, Loader2 } from 'lucide-react';
import { type SubmitEvent, useEffect, useId, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { twoStep } from '@/lib/auth-client';
import { LOCKED_CODE, twoStepErrorMessage } from '@/lib/two-step-client';
import { cn } from '@/lib/utils';

import { AuthBadge, authButton, AuthHeading, authInput, authLabel, BackLink } from './auth-card';
import { CODE_LENGTH, CodeInput } from './code-input';
import { GoogleButton } from './google-button';

/** The sign-in this page finishes is over: it took too long, or five codes were wrong. */
const ENDED = new Set(['INVALID_TWO_FACTOR_COOKIE', 'TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE']);

/** The last step of signing in: a code from the authenticator app, or a backup code. */
export function TwoStepCode() {
  const id = useId();
  const [stopped, setStopped] = useState<'ended' | 'locked' | null>(null);
  const [backup, setBackup] = useState(false);
  const [code, setCode] = useState('');
  const [trust, setTrust] = useState(false);
  const [error, setError] = useState<{ wrong: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const card = useRef<HTMLDivElement>(null);

  // What replaces the form is read out: focus goes to its heading.
  useEffect(() => {
    if (stopped) card.current?.querySelector('h1')?.focus();
  }, [stopped]);
  useEffect(() => {
    input.current?.focus();
  }, [backup]);

  if (stopped) {
    return (
      <div ref={card} className="flex flex-col gap-5">
        <BackLink href="/login">Back to sign in</BackLink>
        <AuthBadge tone="butter">
          <Clock strokeWidth={1.6} />
        </AuthBadge>
        {stopped === 'locked' ? (
          <AuthHeading title="Sign-in is paused">
            There were too many wrong codes, so your account is paused for 15 minutes to keep it
            safe.
          </AuthHeading>
        ) : (
          <>
            <AuthHeading title="Start again">
              This sign-in took too long or had too many wrong codes. Sign in once more to get
              another try.
            </AuthHeading>
            <GoogleButton />
          </>
        )}
      </div>
    );
  }

  const ready = backup ? code.trim() !== '' : code.length === CODE_LENGTH;

  function change(next: string) {
    setCode(next);
    setError(null);
  }

  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ready || busy) return;
    setError(null);
    setBusy(true);
    const { error: err } = await twoStep.signIn({ code: code.trim(), backup, trustDevice: trust });
    // Signed in already: finished in another tab.
    if (!err || err.code === 'ALREADY_SIGNED_IN') {
      // A full load: every server component starts over with the new session.
      window.location.assign('/');
      return;
    }
    setBusy(false);
    if (err.code === LOCKED_CODE) setStopped('locked');
    else if (err.code && ENDED.has(err.code)) setStopped('ended');
    else {
      const wrong = err.code === 'INVALID_CODE' || err.code === 'INVALID_BACKUP_CODE';
      setError({ wrong, text: twoStepErrorMessage(err) });
      // The six boxes start over; a long backup code can be corrected.
      if (wrong && !backup) setCode('');
      input.current?.focus();
    }
  }

  return (
    <>
      <BackLink href="/login">Back to sign in</BackLink>
      <AuthHeading title="One more step">
        {backup
          ? 'Enter one of the backup codes you saved. Each one works once.'
          : 'Open Passwords on your iPhone, or your authenticator app, and enter the code for Raoly.'}
      </AuthHeading>
      <form noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-5">
        {backup ? (
          <div className="flex flex-col gap-2">
            <label htmlFor={`${id}-backup`} className={authLabel}>
              Backup code
            </label>
            <Input
              ref={input}
              id={`${id}-backup`}
              value={code}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder="abc12-DEF34"
              aria-invalid={error?.wrong}
              aria-describedby={error ? `${id}-error` : undefined}
              onChange={(e) => {
                change(e.target.value);
              }}
              className={cn(authInput, 'font-mono')}
            />
          </div>
        ) : (
          <CodeInput
            ref={input}
            value={code}
            invalid={error?.wrong}
            describedBy={error ? `${id}-error` : undefined}
            onChange={change}
          />
        )}

        {error && (
          <p
            id={`${id}-error`}
            role="alert"
            className="flex items-center gap-2 text-[13px] leading-[19px] text-coral"
          >
            <CircleAlert className="size-[18px] shrink-0" strokeWidth={1.6} aria-hidden />
            {error.text}
          </p>
        )}

        <div className="flex items-center justify-between gap-4">
          <label htmlFor={`${id}-trust`} className="text-[13px] leading-[19px] text-ink-muted">
            Don’t ask on this device for 30 days
          </label>
          <Switch id={`${id}-trust`} checked={trust} onCheckedChange={setTrust} />
        </div>

        <div className="flex flex-col gap-3">
          <Button
            type="submit"
            className={cn(
              authButton,
              !busy &&
                'disabled:border-raised disabled:bg-raised disabled:text-ink-faint disabled:opacity-100',
            )}
            disabled={!ready || busy}
          >
            {busy && <Loader2 className="animate-spin" aria-hidden />}
            {busy ? 'Checking…' : 'Sign in'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            className={authButton}
            onClick={() => {
              setBackup(!backup);
              change('');
            }}
          >
            {backup ? 'Use a code from the app' : 'Use a backup code'}
          </Button>
        </div>
      </form>
    </>
  );
}
