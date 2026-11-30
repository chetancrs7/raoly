import Link from 'next/link';

import { getServerSession } from '@/lib/session';

import { SignOutButton } from './sign-out-button';

export async function Header() {
  const session = await getServerSession();

  return (
    <header className="flex items-center justify-between border-b px-6 py-3">
      <Link href="/" className="font-semibold">
        PM Platform
      </Link>
      {session ? (
        <div className="flex items-center gap-3 text-sm">
          <span className="text-muted-foreground">{session.user.email}</span>
          <Link href="/settings/phone" className="underline">
            Phone
          </Link>
          <SignOutButton />
        </div>
      ) : (
        <Link href="/login" className="text-sm underline">
          Sign in
        </Link>
      )}
    </header>
  );
}
