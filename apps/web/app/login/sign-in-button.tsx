'use client';

import { useState } from 'react';

import { signIn } from '@/lib/auth-client';

export function SignInButton() {
  const [loading, setLoading] = useState(false);

  return (
    <button
      onClick={() => {
        setLoading(true);
        // callbackURL must be absolute: a relative '/' would resolve against the
        // API's baseURL (localhost:3001), not the web app. The web origin is in
        // BetterAuth's trustedOrigins, so this redirect is allowed.
        void signIn.social({ provider: 'google', callbackURL: `${window.location.origin}/` });
      }}
      disabled={loading}
      className="bg-primary text-primary-foreground w-full rounded-md px-4 py-2 disabled:opacity-50"
    >
      {loading ? 'Redirecting…' : 'Continue with Google'}
    </button>
  );
}
