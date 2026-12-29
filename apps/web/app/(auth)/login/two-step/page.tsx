/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   h1 One more step (or what stopped it: too many wrong codes, a sign-in
 *      that took too long)
 */

import type { Metadata } from 'next';

import { AuthCard } from '@/components/auth/auth-card';
import { TwoStepCode } from '@/components/auth/two-step-code';

export const metadata: Metadata = { title: 'One more step' };

/** After Google or the SMS code, for an account with two-step sign-in on. */
export default function TwoStepPage() {
  return (
    <AuthCard>
      <TwoStepCode />
    </AuthCard>
  );
}
