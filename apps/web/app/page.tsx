import { APP_NAME } from '@pm/shared';
import Link from 'next/link';

import { env } from '@/lib/env';
import { getServerSession } from '@/lib/session';

export default async function HomePage() {
  const session = await getServerSession();

  return (
    <main className="flex min-h-[calc(100vh-3.5rem)] flex-col items-center justify-center gap-2">
      <h1 className="text-4xl font-bold">{APP_NAME}</h1>
      {session ? (
        <p>Welcome, {session.user.email}</p>
      ) : (
        <Link href="/login" className="underline">
          Sign in
        </Link>
      )}
      <p className="text-gray-500">API: {env.NEXT_PUBLIC_API_URL}</p>
    </main>
  );
}
