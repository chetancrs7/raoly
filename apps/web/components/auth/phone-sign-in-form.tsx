'use client';

import { Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type SubmitEvent, useId, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { normalizePhone, savePendingCode } from '@/lib/pending-phone-code';

import { authButton, authInput, authLabel } from './auth-card';

/** Step 1: the number. The code is entered on its own page, /login/code. */
export function PhoneSignInForm() {
  const router = useRouter();
  const id = useId();
  const recaptcha = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const phone = normalizePhone(value);
    if (!phone) {
      setError('Enter the full number with its country code, like +230 5123 4567.');
      return;
    }
    if (!recaptcha.current) return;
    setError(null);
    setBusy(true);
    try {
      const { sendSignInCode } = await import('@/lib/phone-sign-in');
      const verificationId = await sendSignInCode(phone, recaptcha.current);
      savePendingCode({ phone, typed: value.trim(), verificationId, sentAt: Date.now() });
      router.push('/login/code');
    } catch (err) {
      const { phoneErrorMessage } = await import('@/lib/phone-sign-in');
      setError(phoneErrorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-5">
      <Field data-invalid={error !== null}>
        <FieldLabel htmlFor={id} className={authLabel}>
          Phone number
        </FieldLabel>
        <Input
          id={id}
          type="tel"
          autoComplete="tel"
          placeholder="+230 5123 4567"
          value={value}
          aria-invalid={error !== null}
          aria-describedby={`${id}-hint`}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          className={authInput}
        />
        {error ? (
          <FieldError id={`${id}-hint`} className="text-[13px]">
            {error}
          </FieldError>
        ) : (
          <FieldDescription id={`${id}-hint`} className="text-[13px]">
            For a number already linked to your account.
          </FieldDescription>
        )}
      </Field>
      <Button type="submit" variant="secondary" className={authButton} disabled={busy}>
        {busy && <Loader2 className="animate-spin" aria-hidden />}
        {busy ? 'Sending the code…' : 'Send me a code'}
      </Button>
      {/* absolute: an empty flex child would still add a gap. */}
      <div ref={recaptcha} className="absolute" />
    </form>
  );
}
