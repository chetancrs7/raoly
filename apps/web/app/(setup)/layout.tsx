import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { MainContent } from '@/components/a11y/main-content';
import { SetupProvider } from '@/components/setup/setup-context';
import { SetupPanel } from '@/components/setup/setup-panel';
import { getServerSession } from '@/lib/session';

/**
 * The steps after registering (/welcome …): the preview on the left, the step
 * on the right. Google sign-in sends only a new account here; every step can
 * be left for later, and nothing in the app depends on them.
 */
export default async function SetupLayout({ children }: { children: ReactNode }) {
  const session = await getServerSession();
  if (!session) redirect('/login');

  return (
    <SetupProvider name={session.user.name}>
      <div className="grid min-h-screen lg:grid-cols-2">
        <SetupPanel />
        <MainContent className="flex items-center justify-center px-4 py-12 outline-none sm:px-8">
          {children}
        </MainContent>
      </div>
    </SetupProvider>
  );
}
