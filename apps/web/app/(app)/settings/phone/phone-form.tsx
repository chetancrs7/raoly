'use client';

import {
  type ConfirmationResult,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { useRouter } from 'next/navigation';
import { type SubmitEvent, useEffect, useRef, useState } from 'react';

import { linkPhone } from '@/lib/auth-client';
import { firebaseAuth } from '@/lib/firebase';

type Step = 'phone' | 'otp' | 'done';

export function PhoneForm({ initialPhone }: { initialPhone: string | null }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState(initialPhone ?? '');
  const [code, setCode] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const verifierRef = useRef<RecaptchaVerifier | null>(null);

  // One reCAPTCHA verifier per mount; Firebase refuses to render a second one
  // into the same container.
  useEffect(
    () => () => {
      verifierRef.current?.clear();
      verifierRef.current = null;
    },
    [],
  );

  async function sendCode(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      // Invisible reCAPTCHA — required by Firebase before it sends the SMS.
      verifierRef.current ??= new RecaptchaVerifier(firebaseAuth, 'recaptcha-container', {
        size: 'invisible',
      });
      const result = await signInWithPhoneNumber(firebaseAuth, phone, verifierRef.current);
      setConfirmation(result);
      setStep('otp');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send code');
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!confirmation) return;
    setError(null);
    setBusy(true);
    try {
      const credential = await confirmation.confirm(code);
      const idToken = await credential.user.getIdToken();
      // Link the verified number to the signed-in Better Auth user. Better Auth
      // owns the session; the Firebase sign-in was only needed for the token.
      const { error: linkError } = await linkPhone({ idToken });
      await firebaseSignOut(firebaseAuth);
      if (linkError) throw new Error(linkError.message ?? 'Could not link phone number');
      setStep('done');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setBusy(false);
    }
  }

  if (step === 'done') {
    return <p className="text-sm text-green-600">✓ Phone verified: {phone}</p>;
  }

  return (
    <div className="space-y-4">
      <div id="recaptcha-container" />
      {step === 'phone' && (
        <form onSubmit={(e) => void sendCode(e)} className="space-y-3">
          <label htmlFor="phone" className="block text-sm">
            Phone number (E.164, e.g. +14155552671)
          </label>
          <input
            id="phone"
            type="tel"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
            }}
            placeholder="+14155552671"
            className="w-full rounded border p-2"
            required
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50"
          >
            {busy ? 'Sending…' : 'Send code'}
          </button>
        </form>
      )}
      {step === 'otp' && (
        <form onSubmit={(e) => void verifyCode(e)} className="space-y-3">
          <label htmlFor="code" className="block text-sm">
            6-digit code
          </label>
          <input
            id="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
            }}
            maxLength={6}
            className="w-full rounded border p-2 text-center text-lg tracking-widest"
            required
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50"
          >
            {busy ? 'Verifying…' : 'Verify'}
          </button>
          <button
            type="button"
            onClick={() => {
              setStep('phone');
              setCode('');
            }}
            className="text-sm underline"
          >
            Use a different number
          </button>
        </form>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
