'use client';

import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { GoogleLogo } from '@/components/integrations/brand-logos';
import { Button } from '@/components/ui/button';
import { signIn } from '@/lib/auth-client';

/** Signs in, or on a first visit creates the account: Google does both. */
export function GoogleButton() {
  const [loading, setLoading] = useState(false);

  async function start() {
    setLoading(true);
    // Absolute URLs: a relative '/' would resolve against the API's baseURL
    // (localhost:3001), not the web app. The web origin is in BetterAuth's
    // trustedOrigins, so these redirects are allowed.
    const { origin } = window.location;
    const { error } = await signIn.social({
      provider: 'google',
      callbackURL: `${origin}/`,
      errorCallbackURL: `${origin}/login`,
    });
    // On success the browser is already leaving for Google: stay busy.
    if (error) {
      setLoading(false);
      toast.error('Couldn’t reach Google sign-in. Try again.');
    }
  }

  return (
    <Button
      className="h-[52px] w-full gap-2.5 text-[15px]"
      disabled={loading}
      onClick={() => void start()}
    >
      {loading ? <Loader2 className="animate-spin" aria-hidden /> : <GoogleLogo />}
      {loading ? 'Opening Google…' : 'Continue with Google'}
    </Button>
  );
}
