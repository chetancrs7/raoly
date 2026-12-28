/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   h1 What should we call you?
 */

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { AuthCard, AuthHeading } from '@/components/auth/auth-card';
import { NameStep } from '@/components/setup/name-step';
import { SetupProgress } from '@/components/setup/setup-progress';
import { getServerSession } from '@/lib/session';

export const metadata: Metadata = { title: 'Welcome' };

export default async function WelcomePage() {
  const session = await getServerSession();
  if (!session) redirect('/login');

  return (
    <AuthCard>
      <SetupProgress step={1} />
      <AuthHeading title="What should we call you?">
        Raoly greets you by this name on your dashboard.
      </AuthHeading>
      <NameStep email={session.user.email} savedName={session.user.name} />
    </AuthCard>
  );
}
