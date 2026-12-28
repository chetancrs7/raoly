/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   h1 Start your first project
 */

import type { Metadata } from 'next';

import { AuthCard, AuthHeading } from '@/components/auth/auth-card';
import { ProjectStep } from '@/components/setup/project-step';
import { SetupProgress } from '@/components/setup/setup-progress';

export const metadata: Metadata = { title: 'Your first project' };

export default function WelcomeProjectPage() {
  return (
    <AuthCard>
      <SetupProgress step={3} back="/welcome/tools" />
      <AuthHeading title="Start your first project">What are you working on right now?</AuthHeading>
      <ProjectStep />
    </AuthCard>
  );
}
