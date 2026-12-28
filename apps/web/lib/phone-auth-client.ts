import type { BetterAuthClientPlugin } from 'better-auth/client';

import type { TwoStepRedirect } from './two-step-client';

export interface PhoneSignInResult {
  user: { id: string; email: string; name: string; image: string | null };
  session: { id: string; expiresAt: string; token: string };
}

export interface PhoneLinkResult {
  phoneNumber: string;
  phoneNumberVerified: boolean;
}

/**
 * Typed client actions for the API's phone endpoints.
 *
 * `better-auth-firebase-auth/client` exposes the same `signInWithPhone` action,
 * but declares its plugin as a bare `BetterAuthClientPlugin`, so its actions
 * are untyped and the whole auth client degrades to `any` under our strict
 * type-aware lint. These two actions are all the web app needs.
 */
export const phoneAuthClientPlugin = () =>
  ({
    id: 'phone-auth',
    getActions: ($fetch) => ({
      /** Phone sign-in (better-auth-firebase-auth on the API). Opens a new session. */
      signInWithPhone: (data: { idToken: string }) =>
        $fetch<PhoneSignInResult & TwoStepRedirect>('/firebase-auth/sign-in-with-phone', {
          method: 'POST',
          body: data,
        }),
      /** Links a verified phone to the *current* user (see API link-phone.plugin.ts). */
      linkPhone: (data: { idToken: string }) =>
        $fetch<PhoneLinkResult>('/phone/link', { method: 'POST', body: data }),
    }),
  }) satisfies BetterAuthClientPlugin;
