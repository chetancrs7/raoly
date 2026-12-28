'use client';

import { ChevronLeft, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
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
  maskPhone,
  parsePendingCode,
  type PendingCode,
  readPendingCode,
  savePendingCode,
} from '@/lib/pending-phone-code';
import { cn } from '@/lib/utils';

const LENGTH = 6;
const RESEND_AFTER_SECONDS = 30;

const noSubscription = () => () => undefined;

/** Step 2 of SignIn.html: the 6-digit code, then a Raoly session. */
export function PhoneCodeForm() {
  const router = useRouter();
  const raw = useSyncExternalStore(noSubscription, readPendingCode, () => null);
  const pending = useMemo(() => parsePendingCode(raw), [raw]);

  // Read directly: on the first render the server's null is still in place.
  useEffect(() => {
    if (!parsePendingCode(readPendingCode())) router.replace('/login');
  }, [router]);

  return (
    <>
      <Link
        href="/login"
        className="inline-flex w-fit items-center gap-1 rounded-control text-sm text-ink-muted transition-colors duration-160 ease-raoly outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ChevronLeft className="size-4" strokeWidth={1.6} aria-hidden />
        Use a different number
      </Link>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-[28px] leading-tight">Enter the code</h1>
        <p className="min-h-5 text-sm text-ink-muted">
          {pending && `We sent a 6-digit code to ${maskPhone(pending.phone)}.`}
        </p>
      </div>
      {pending && <CodeFields initial={pending} />}
    </>
  );
}

function CodeFields({ initial }: { initial: PendingCode }) {
  const [pending, setPending] = useState(initial);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'verify' | 'resend' | null>(null);
  const wait = useSecondsUntil(pending.sentAt + RESEND_AFTER_SECONDS * 1000);
  const input = useRef<HTMLInputElement>(null);
  const recaptcha = useRef<HTMLDivElement>(null);

  async function verify(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy('verify');
    const phoneSignIn = await import('@/lib/phone-sign-in');
    try {
      await phoneSignIn.signInWithCode(pending.verificationId, code);
      clearPendingCode();
      // A full load: every server component starts over with the new session.
      window.location.assign('/');
    } catch (err) {
      setError(phoneSignIn.phoneErrorMessage(err));
      setCode('');
      setBusy(null);
      input.current?.focus();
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
      setPending(next);
      setCode('');
      toast.success('New code sent');
    } catch (err) {
      setError(phoneSignIn.phoneErrorMessage(err));
    } finally {
      setBusy(null);
    }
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
          aria-invalid={error !== null}
          aria-describedby={error ? 'code-error' : undefined}
          value={code}
          onChange={(e) => {
            setCode(e.target.value.replace(/\D/g, '').slice(0, LENGTH));
            setError(null);
          }}
          className="absolute inset-0 z-10 w-full cursor-text opacity-0"
        />
        <div aria-hidden className="grid grid-cols-6 gap-2">
          {Array.from({ length: LENGTH }, (_, i) => (
            <span
              key={i}
              className={cn(
                'flex h-14 items-center justify-center rounded-[12px] border bg-canvas font-display text-2xl tabular-nums transition-colors duration-160',
                error ? 'border-coral' : 'border-border-strong',
                i === Math.min(code.length, LENGTH - 1) && 'group-focus-within:border-ink',
              )}
            >
              {code[i]}
            </span>
          ))}
        </div>
      </div>
      {error && (
        <p id="code-error" role="alert" className="text-[13px] text-coral">
          {error}
        </p>
      )}
      <Button
        type="submit"
        className="h-[52px] w-full text-[15px]"
        disabled={code.length < LENGTH || busy !== null}
      >
        {busy === 'verify' && <Loader2 className="animate-spin" aria-hidden />}
        {busy === 'verify' ? 'Checking…' : 'Verify'}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="w-fit self-center"
        disabled={wait > 0 || busy !== null}
        onClick={() => void resend()}
      >
        {busy === 'resend'
          ? 'Sending…'
          : wait > 0
            ? `Send a new code in ${String(wait)}s`
            : 'Send a new code'}
      </Button>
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
