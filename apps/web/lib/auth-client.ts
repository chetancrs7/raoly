import { inferAdditionalFields } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

import { env } from './env';
import { phoneAuthClientPlugin } from './phone-auth-client';

export const authClient = createAuthClient({
  baseURL: `${env.NEXT_PUBLIC_API_URL}/api/auth`,
  fetchOptions: { credentials: 'include' },
  plugins: [
    // authClient.signInWithPhone / authClient.linkPhone
    phoneAuthClientPlugin(),
    // Mirrors the API's user.additionalFields so session.user.phoneNumber is typed.
    inferAdditionalFields({
      user: {
        phoneNumber: { type: 'string', required: false, input: false },
        phoneNumberVerified: { type: 'boolean', required: false, input: false },
      },
    }),
  ],
});

export const { useSession, signIn, signOut } = authClient;
// signInWithPhone opens a new session (phone-only sign-in); linkPhone attaches a
// verified number to the signed-in user. The settings page uses linkPhone.
export const { signInWithPhone, linkPhone } = authClient;
