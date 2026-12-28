import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { MainContent } from '@/components/a11y/main-content';
import { AuthHero } from '@/components/auth/auth-hero';
import { getServerSession } from '@/lib/session';

/**
 * docs/design SignIn.html: what Raoly is on the left, the card on the right.
 * The first page anyone signed out sees: every other route redirects here.
 * Below 1024px only the card shows.
 */
export default async function AuthLayout({ children }: { children: ReactNode }) {
  const session = await getServerSession();
  if (session) redirect('/');

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <AuthHero />
      <MainContent className="flex items-center justify-center px-4 py-12 outline-none sm:px-8">
        {children}
      </MainContent>
    </div>
  );
}
