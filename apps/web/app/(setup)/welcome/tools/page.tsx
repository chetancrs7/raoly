/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   h1 Connect your tools
 */

import type { Metadata } from 'next';
import { Suspense } from 'react';

import { AuthCard, AuthHeading } from '@/components/auth/auth-card';
import { SetupProgress } from '@/components/setup/setup-progress';
import { ToolsStep } from '@/components/setup/tools-step';

export const metadata: Metadata = { title: 'Connect your tools' };

/** Google returns here after the consent screen (?connected=1 or ?error=…). */
export default function WelcomeToolsPage() {
  return (
    <AuthCard>
      <SetupProgress step={2} back="/welcome" />
      <AuthHeading title="Connect your tools">
        Pick any you use. You can disconnect them later.
      </AuthHeading>
      <Suspense>
        <ToolsStep />
      </Suspense>
    </AuthCard>
  );
}
