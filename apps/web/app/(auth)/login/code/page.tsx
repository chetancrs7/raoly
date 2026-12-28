/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   h1 Enter the code
 */

import type { Metadata } from 'next';

import { AuthCard } from '@/components/auth/auth-card';
import { PhoneCodeForm } from '@/components/auth/phone-code-form';

export const metadata: Metadata = { title: 'Enter the code' };

/** Step 2 of phone sign-in. Opened without a code on its way, it goes back to /login. */
export default function PhoneCodePage() {
  return (
    <AuthCard>
      <PhoneCodeForm />
    </AuthCard>
  );
}
