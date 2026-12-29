import { inferAdditionalFields } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

import { authBase } from './api-url';
import { phoneAuthClientPlugin } from './phone-auth-client';
import { twoStepClientPlugin } from './two-step-client';

export const authClient = createAuthClient({
  baseURL: authBase(),
  fetchOptions: { credentials: 'include' },
  plugins: [
    // authClient.signInWithPhone / authClient.linkPhone
    phoneAuthClientPlugin(),
    // authClient.twoStep
    twoStepClientPlugin(),
    // Mirrors the API's user.additionalFields so session.user.phoneNumber is typed.
    inferAdditionalFields({
      user: {
        phoneNumber: { type: 'string', required: false, input: false },
        phoneNumberVerified: { type: 'boolean', required: false, input: false },
        twoFactorEnabled: { type: 'boolean', required: false, input: false },
      },
    }),
  ],
});

export const { useSession, signIn, signOut } = authClient;
// signInWithPhone opens a new session (phone-only sign-in); linkPhone attaches a
// verified number to the signed-in user. /login/code uses the first, the settings
// page the second.
export const { signInWithPhone, linkPhone } = authClient;
export const { twoStep } = authClient;
