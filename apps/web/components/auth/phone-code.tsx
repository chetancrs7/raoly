'use client';

import { CircleAlert, Clock, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  type ReactNode,
  type SubmitEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  clearPendingCode,
  parsePendingCode,
  type PendingCode,
  readPendingCode,
  savePendingCode,
} from '@/lib/pending-phone-code';
import { cn } from '@/lib/utils';

import { AuthBadge, authButton, AuthHeading, BackButton, BackLink } from './auth-card';
import { GoogleButton } from './google-button';

const LENGTH = 6;
const RESEND_AFTER_SECONDS = 30;

const noSubscription = () => () => undefined;

/** The code itself, or what the card shows instead of it. */
type View = 'code' | 'help' | 'paused' | 'unlinked';

/** Step 2 of phone sign-in: the 6-digit code, then a Raoly session. */
export function PhoneCode() {
  const router = useRouter();
  const raw = useSyncExternalStore(noSubscription, readPendingCode, () => null);
  const stored = useMemo(() => parsePendingCode(raw), [raw]);
  const [resent, setResent] = useState<PendingCode | null>(null);
  const [view, setView] = useState<View>('code');
  const pending = resent ?? stored;

  // Read directly: on the first render the server's null is still in place.
  useEffect(() => {
    if (!parsePendingCode(readPendingCode())) router.replace('/login');
  }, [router]);

  if (view === 'help') {
    return (
      <Card key={view}>
        <BackButton
          onClick={() => {
            setView('code');
          }}
        >
          Back
        </BackButton>
        <AuthHeading title="Can’t get to your phone?">
          Every Raoly account starts with Google, so you can always get in that way. Then link
          another number in Settings.
        </AuthHeading>
        <GoogleButton />
      </Card>
    );
  }
  if (view === 'paused') {
    return (
      <Card key={view}>
        <BackLink href="/login">Back to sign in</BackLink>
        <AuthBadge tone="butter">
          <Clock strokeWidth={1.6} />
        </AuthBadge>
        <AuthHeading title="Phone sign-in is paused">
          There were too many tries with this number, so it’s paused for a while to keep your
          account safe. Google still works.
        </AuthHeading>
        <GoogleButton />
      </Card>
    );
  }
  if (view === 'unlinked') {
    return (
      <Card key={view}>
        <BackLink href="/login">Change number</BackLink>
        <AuthHeading title="No account uses this number">
          Sign in with Google, then link {pending?.typed ?? 'it'} in Settings to use it here.
        </AuthHeading>
        <GoogleButton />
        <p className="text-center text-[13px] text-ink-muted">
          New here?{' '}
          <Link
            href="/register"
            className="rounded-sm font-medium text-ink underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            Create an account
          </Link>
        </p>
      </Card>
    );
  }
  return (
    <>
      <BackLink href="/login">Change number</BackLink>
      <AuthHeading title="Enter your code">
        {pending ? `We sent 6 digits to ${pending.typed}.` : 'One moment…'}
      </AuthHeading>
      {pending && <CodeFields pending={pending} onResent={setResent} onView={setView} />}
    </>
  );
}

/** Replaces the code: focus goes to its heading, so it is read out. */
function Card({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector('h1')?.focus();
  }, []);
  return (
    <div ref={ref} className="flex flex-col gap-5">
      {children}
    </div>
  );
}

function CodeFields({
  pending,
  onResent,
  onView,
}: {
  pending: PendingCode;
  onResent: (next: PendingCode) => void;
  onView: (view: View) => void;
}) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<{ kind: 'wrong' | 'expired' | 'other'; text: string } | null>(
    null,
  );
  const [busy, setBusy] = useState<'verify' | 'resend' | null>(null);
  const wait = useSecondsUntil(pending.sentAt + RESEND_AFTER_SECONDS * 1000);
  const input = useRef<HTMLInputElement>(null);
  const recaptcha = useRef<HTMLDivElement>(null);
  const refused = error !== null && error.kind !== 'other';

  function report(phoneSignIn: typeof import('@/lib/phone-sign-in'), err: unknown) {
    const kind = phoneSignIn.phoneErrorKind(err);
    if (kind === 'paused' || kind === 'unlinked') {
      // An unlinked number stays, for the card to name it.
      if (kind === 'paused') clearPendingCode();
      onView(kind);
      return;
    }
    setError({ kind, text: phoneSignIn.phoneErrorMessage(err) });
    input.current?.focus();
  }

  async function verify(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (code.length < LENGTH || busy) return;
    setError(null);
    setBusy('verify');
    const phoneSignIn = await import('@/lib/phone-sign-in');
    try {
      await phoneSignIn.signInWithCode(pending.verificationId, code);
      clearPendingCode();
      // A full load: every server component starts over with the new session.
      window.location.assign('/');
    } catch (err) {
      setBusy(null);
      report(phoneSignIn, err);
    }
  }

  async function resend() {
    if (!recaptcha.current) return;
    setError(null);
    setBusy('resend');
    const phoneSignIn = await import('@/lib/phone-sign-in');
    try {
      const verificationId = await phoneSignIn.sendSignInCode(pending.phone, recaptcha.current);
      const next = { ...pending, verificationId, sentAt: Date.now() };
      savePendingCode(next);
      onResent(next);
      setCode('');
      toast.success('New code sent');
    } catch (err) {
      report(phoneSignIn, err);
    } finally {
      setBusy(null);
    }
  }

  function startOver() {
    setCode('');
    setError(null);
    input.current?.focus();
  }

  return (
    <form noValidate onSubmit={(e) => void verify(e)} className="flex flex-col gap-5">
      {/* One real input over six drawn boxes, so pasting, autofill from the
          SMS and screen readers all work as with any text field. */}
      <div className="group relative">
        <input
          ref={input}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-label="6-digit code"
          aria-invalid={refused}
          aria-describedby={error ? 'code-error' : undefined}
          value={code}
          onChange={(e) => {
            setCode(e.target.value.replace(/\D/g, '').slice(0, LENGTH));
            setError(null);
          }}
          className="absolute inset-0 z-10 w-full cursor-text opacity-0"
        />
        <div aria-hidden className="grid grid-cols-6 gap-2 sm:gap-2.5">
          {Array.from({ length: LENGTH }, (_, i) => (
            <span
              key={i}
              className={cn(
                'flex h-[60px] items-center justify-center rounded-control border bg-canvas font-display text-[28px] transition-colors duration-160',
                refused ? 'border-coral text-coral' : 'border-border-strong',
                !refused && code[i] && 'border-ink-faint/60',
                !refused &&
                  i === Math.min(code.length, LENGTH - 1) &&
                  'group-focus-within:border-ink',
              )}
            >
              {code[i] ??
                (i === code.length && (
                  <span className="hidden h-6 w-0.5 rounded-full bg-mint group-focus-within:block motion-safe:animate-pulse" />
                ))}
            </span>
          ))}
        </div>
      </div>

      {error ? (
        <p
          id="code-error"
          role="alert"
          className="flex items-center gap-2 text-[13px] leading-[19px] text-coral"
        >
          <CircleAlert className="size-[18px] shrink-0" strokeWidth={1.6} aria-hidden />
          {error.text}
        </p>
      ) : (
        <p className="text-[13px] leading-[19px] text-ink-faint">
          {busy === 'resend' ? (
            'Sending a new code…'
          ) : wait > 0 ? (
            `Send a new code in 0:${String(wait).padStart(2, '0')}`
          ) : (
            <>
              Nothing yet?{' '}
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void resend()}
                className="rounded-sm font-medium text-ink underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              >
                Send a new code
              </button>
            </>
          )}
        </p>
      )}

      <div className="flex flex-col gap-3">
        {error?.kind === 'wrong' ? (
          <Button type="button" className={authButton} onClick={startOver}>
            Try again
          </Button>
        ) : (
          error?.kind !== 'expired' && (
            <Button
              type="submit"
              className={cn(
                authButton,
                busy === null &&
                  'disabled:border-raised disabled:bg-raised disabled:text-ink-faint disabled:opacity-100',
              )}
              disabled={code.length < LENGTH || busy !== null}
            >
              {busy === 'verify' && <Loader2 className="animate-spin" aria-hidden />}
              {busy === 'verify' ? 'Checking…' : 'Sign in'}
            </Button>
          )
        )}
        {refused && (
          <Button
            type="button"
            variant={error.kind === 'expired' ? 'default' : 'secondary'}
            className={authButton}
            disabled={wait > 0 || busy !== null}
            onClick={() => void resend()}
          >
            {wait > 0 ? `Send a new code in 0:${String(wait).padStart(2, '0')}` : 'Send a new code'}
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          className={authButton}
          onClick={() => {
            onView('help');
          }}
        >
          I can’t get codes on this phone
        </Button>
      </div>
      {/* absolute: an empty flex child would still add a gap. */}
      <div ref={recaptcha} className="absolute" />
    </form>
  );
}

/** Whole seconds left until `time`, counting down to 0. */
function useSecondsUntil(time: number): number {
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, Math.ceil((time - now) / 1000));
  const waiting = left > 0;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [waiting, time]);
  // A new code can be sent long after `now` last moved: never show more than the wait.
  return Math.min(left, RESEND_AFTER_SECONDS);
}
