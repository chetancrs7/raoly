/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   h1 Create your account
 */

import { Check } from 'lucide-react';
import type { Metadata } from 'next';

import { AuthCard, AuthHeading, AuthTabs } from '@/components/auth/auth-card';
import { GoogleButton } from '@/components/auth/google-button';

export const metadata: Metadata = { title: 'Register' };

const NOTES = [
  'Uses only your name and email from Google',
  'Connect Calendar, Tasks, Gmail and Drive later, if you want them',
  'Link your phone in Settings to sign in with a code',
];

/** Google creates the account on the first sign-in, so there is no form. */
export default function RegisterPage() {
  return (
    <AuthCard>
      <AuthTabs current="register" />
      <AuthHeading title="Create your account">
        No password needed. Use your Google account.
      </AuthHeading>
      <GoogleButton label="Sign up with Google" />
      <ul className="flex flex-col gap-2.5 border-t border-border-strong pt-5 text-[13px] text-ink-soft">
        {NOTES.map((note) => (
          <li key={note} className="flex items-start gap-2.5">
            <span className="mt-px flex size-[18px] shrink-0 items-center justify-center rounded-full bg-mint-tint text-mint">
              <Check className="size-3" strokeWidth={2.4} aria-hidden />
            </span>
            {note}
          </li>
        ))}
      </ul>
    </AuthCard>
  );
}
