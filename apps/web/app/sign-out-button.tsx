'use client';

import { useRouter } from 'next/navigation';

import { signOut } from '@/lib/auth-client';

export function SignOutButton() {
  const router = useRouter();

  return (
    <button
      onClick={() => {
        void signOut().then(() => {
          router.push('/login');
          router.refresh();
        });
      }}
      className="text-sm underline"
    >
      Sign out
    </button>
  );
}
