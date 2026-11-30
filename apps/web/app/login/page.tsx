import { redirect } from 'next/navigation';

import { getServerSession } from '@/lib/session';

import { SignInButton } from './sign-in-button';

export default async function LoginPage() {
  const session = await getServerSession();
  if (session) redirect('/');

  return (
    <main className="flex min-h-screen items-center justify-center">
      <div className="w-full max-w-sm space-y-6 rounded-lg border p-8">
        <h1 className="text-2xl font-semibold">Sign in to PM Platform</h1>
        <p className="text-muted-foreground text-sm">
          Continue with Google to access your projects.
        </p>
        <SignInButton />
      </div>
    </main>
  );
}
