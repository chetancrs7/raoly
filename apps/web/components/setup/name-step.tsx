'use client';

import { Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type SubmitEvent, useId, useState } from 'react';
import { toast } from 'sonner';

import { authButton, authInput, authLabel } from '@/components/auth/auth-card';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { authClient } from '@/lib/auth-client';

import { initials, useSetup } from './setup-context';

const MAX_NAME = 80;

/** Step 1: the name from Google, to keep or change. */
export function NameStep({ email, savedName }: { email: string; savedName: string }) {
  const router = useRouter();
  const id = useId();
  const { name, setName } = useSetup();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const next = name.trim();
    if (!next) {
      setError('Enter the name you’d like to see');
      return;
    }
    if (next !== savedName) {
      setBusy(true);
      const { error: failed } = await authClient.updateUser({ name: next });
      setBusy(false);
      if (failed) {
        toast.error('Couldn’t save your name. Try again.');
        return;
      }
      // The pages already rendered on the server still have the old name.
      router.refresh();
    }
    router.push('/welcome/tools');
  }

  return (
    <form noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-5">
      <div className="flex min-w-0 items-center gap-4">
        <span
          aria-hidden
          className="flex size-16 shrink-0 items-center justify-center rounded-full bg-mint-tint font-display text-xl text-mint"
        >
          {initials(name)}
        </span>
        <p className="min-w-0 text-[13px] leading-[19px] text-ink-faint">
          Signed in as
          <span className="block truncate text-ink">{email}</span>
        </p>
      </div>
      <Field data-invalid={error !== null}>
        <FieldLabel htmlFor={id} className={authLabel}>
          Full name
        </FieldLabel>
        <Input
          id={id}
          autoComplete="name"
          maxLength={MAX_NAME}
          value={name}
          aria-invalid={error !== null}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
          className={authInput}
        />
        {error && (
          <FieldError id={`${id}-error`} className="text-[13px]">
            {error}
          </FieldError>
        )}
      </Field>
      <Button type="submit" className={authButton} disabled={busy}>
        {busy && <Loader2 className="animate-spin" aria-hidden />}
        {busy ? 'Saving…' : 'Continue'}
      </Button>
    </form>
  );
}
