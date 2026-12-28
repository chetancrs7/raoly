/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   h1 You're all set, {name}
 */

import type { Metadata } from 'next';

import { AuthCard } from '@/components/auth/auth-card';
import { DoneStep } from '@/components/setup/done-step';

export const metadata: Metadata = { title: 'All set' };

export default function WelcomeDonePage() {
  return (
    <AuthCard>
      <DoneStep />
    </AuthCard>
  );
}
