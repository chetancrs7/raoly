/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   h1 Enter your code (or what stopped it: a number nobody linked, too many
 *      tries, no way to get the code)
 */

import type { Metadata } from 'next';

import { AuthCard } from '@/components/auth/auth-card';
import { PhoneCode } from '@/components/auth/phone-code';

export const metadata: Metadata = { title: 'Enter your code' };

/** Step 2 of phone sign-in. Opened without a code on its way, it goes back to /login. */
export default function PhoneCodePage() {
  return (
    <AuthCard>
      <PhoneCode />
    </AuthCard>
  );
}
