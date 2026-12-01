import { redirect } from 'next/navigation';

import { getServerSession } from '@/lib/session';

import { PhoneForm } from './phone-form';

export default async function PhoneSettingsPage() {
  const session = await getServerSession();
  if (!session) redirect('/login');

  const { phoneNumber, phoneNumberVerified } = session.user;

  return (
    <main className="mx-auto max-w-md space-y-6 p-6">
      <h1 className="text-xl font-semibold">Phone verification</h1>
      <p className="text-sm text-muted-foreground">
        Add a phone number for OTP sign-in. You can still use Google anytime.
      </p>
      {phoneNumber && phoneNumberVerified && (
        <p className="text-sm">
          Verified number on file: <span className="font-medium">{phoneNumber}</span>
        </p>
      )}
      <PhoneForm initialPhone={phoneNumber ?? null} />
    </main>
  );
}
