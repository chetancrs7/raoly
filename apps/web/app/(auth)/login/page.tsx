/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   h1 Welcome back
 */

import type { Metadata } from 'next';

import { AuthCard, AuthDivider, AuthTabs } from '@/components/auth/auth-card';
import { GoogleButton } from '@/components/auth/google-button';
import { PhoneSignInForm } from '@/components/auth/phone-sign-in-form';

export const metadata: Metadata = { title: 'Sign in' };

/** Where Better Auth returns when Google sign-in fails: /login?error=… */
function signInError(error: string | undefined) {
  if (!error) return null;
  return error === 'access_denied'
    ? 'You cancelled at Google. Nothing was changed.'
    : 'Google sign-in didn’t finish. Try again.';
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { error } = await searchParams;
  const message = signInError(Array.isArray(error) ? error[0] : error);

  return (
    <AuthCard>
      <AuthTabs current="login" />
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-[28px] leading-tight">Welcome back</h1>
        <p className="text-sm text-ink-muted">Sign in to pick up where you left off.</p>
      </div>
      {message && (
        <p role="alert" className="rounded-control bg-coral-tint px-4 py-3 text-[13px] text-coral">
          {message}
        </p>
      )}
      <GoogleButton />
      <AuthDivider>or use your phone</AuthDivider>
      <PhoneSignInForm />
    </AuthCard>
  );
}
