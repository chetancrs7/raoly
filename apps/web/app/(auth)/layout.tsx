import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { MainContent } from '@/components/a11y/main-content';
import { AuthPanel } from '@/components/auth/auth-panel';
import { getServerSession } from '@/lib/session';

/**
 * What Raoly is on the left, the card on the right. The first page anyone
 * signed out sees: every other route redirects here. Below 1024px only the
 * card shows.
 */
export default async function AuthLayout({ children }: { children: ReactNode }) {
  const session = await getServerSession();
  if (session) redirect('/');

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <AuthPanel />
      <MainContent className="flex items-center justify-center px-4 py-12 outline-none sm:px-8">
        {children}
      </MainContent>
    </div>
  );
}
