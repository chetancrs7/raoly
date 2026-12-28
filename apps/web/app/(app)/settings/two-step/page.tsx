/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   h1 Two-step sign-in
 *     h2 Authenticator app
 */

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { PageHeader } from '@/components/page-header';
import { TwoStepCard } from '@/components/settings/two-step-card';
import { getServerSession } from '@/lib/session';

export const metadata: Metadata = { title: 'Two-step sign-in' };

export default async function TwoStepSettingsPage() {
  const session = await getServerSession();
  if (!session) redirect('/login');

  return (
    <>
      <PageHeader
        title="Two-step sign-in"
        description="After Google or your phone number, Raoly also asks for a code from your phone."
      />
      <div className="max-w-xl">
        <TwoStepCard enabled={session.user.twoFactorEnabled === true} />
      </div>
    </>
  );
}
