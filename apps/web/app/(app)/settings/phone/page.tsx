/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   h1 Phone verification
 */

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { PageHeader } from '@/components/page-header';
import { getServerSession } from '@/lib/session';

import { PhoneForm } from './phone-form';

export const metadata: Metadata = { title: 'Phone verification' };

export default async function PhoneSettingsPage() {
  // The (app) layout already redirects signed-out visitors; this cached read
  // reuses its session and narrows the type for the page.
  const session = await getServerSession();
  if (!session) redirect('/login');

  const { phoneNumber, phoneNumberVerified } = session.user;

  return (
    <>
      <PageHeader
        title="Phone verification"
        description="Add a phone number for OTP sign-in. You can still use Google anytime."
      />
      <div className="max-w-md space-y-6">
        {phoneNumber && phoneNumberVerified && (
          <p className="text-sm">
            Verified number on file: <span className="font-medium">{phoneNumber}</span>
          </p>
        )}
        <PhoneForm initialPhone={phoneNumber ?? null} />
      </div>
    </>
  );
}
