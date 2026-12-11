/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   h1 Sign in to Raoly
 */

import Link from 'next/link';
import { redirect } from 'next/navigation';

import { getServerSession } from '@/lib/session';

import { SignInButton } from './sign-in-button';

export default async function LoginPage() {
  const session = await getServerSession();
  if (session) redirect('/');

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex min-h-screen items-center justify-center outline-none"
    >
      <div className="w-full max-w-sm space-y-6 rounded-lg border p-8">
        <h1 className="text-2xl font-semibold">Sign in to Raoly</h1>
        <p className="text-sm text-muted-foreground">
          Continue with Google to access your projects.
        </p>
        <SignInButton />
        {/* v1: phone is linked to an existing account first (needs a session);
            a standalone phone-only sign-in page can come in a later branch. */}
        <p className="text-sm text-muted-foreground">
          Sign in with phone instead?{' '}
          <Link href="/settings/phone" className="underline">
            Verify your phone first.
          </Link>
        </p>
      </div>
    </main>
  );
}
