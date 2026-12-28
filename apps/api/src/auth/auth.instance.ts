import { account, db, session, twoFactor, user, verification } from '@pm/db';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { firebaseAuthPlugin } from 'better-auth-firebase-auth/server';
import type { Auth as FirebaseAdminAuth } from 'firebase-admin/auth';

import { env } from '../env';
import { firebaseAdminAuth } from '../firebase';
import { linkPhonePlugin } from './link-phone.plugin';
import { linkedPhoneOnlyPlugin } from './linked-phone-only.plugin';
import { TWO_STEP_DISABLED_PATHS, twoStepPlugins } from './two-step.plugin';

const SESSION_DAYS = 30;

export interface AuthDeps {
  firebaseAdminAuth: FirebaseAdminAuth;
}

/** Builds the BetterAuth instance. A factory so tests can pass a stand-in verifier. */
export function createAuth(deps: AuthDeps) {
  return betterAuth({
    database: drizzleAdapter(db, {
      provider: 'pg',
      // Singular table names, matching the schema generated in Branch 6.
      schema: { user, session, account, verification, twoFactor },
    }),
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    trustedOrigins: [env.WEB_URL, env.CORS_ORIGIN],
    user: {
      // Columns that exist since Branch 6. Declaring them makes BetterAuth read
      // and write them and include them in session.user. `input: false` keeps
      // clients from setting them directly; only /phone/link writes them.
      additionalFields: {
        phoneNumber: { type: 'string', required: false, input: false },
        phoneNumberVerified: {
          type: 'boolean',
          required: false,
          defaultValue: false,
          input: false,
        },
      },
    },
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        // Requested scopes — deliberately minimal for this branch. Google API
        // scopes (Calendar/Tasks/Gmail/Drive) are added when those integrations
        // are built (Branches 26–35), via a separate "connected accounts" flow.
        // Adding them here would force re-consent on every login, which is bad UX.
        scope: ['openid', 'email', 'profile'],
        // Use exactly the list above; otherwise BetterAuth appends its own
        // defaults (the same three) and the consent URL repeats every scope.
        disableDefaultScope: true,
      },
    },
    disabledPaths: TWO_STEP_DISABLED_PATHS,
    plugins: [
      // Refuses phone sign-in for a number nobody linked (see linked-phone-only.plugin.ts).
      linkedPhoneOnlyPlugin({ firebaseAdminAuth: deps.firebaseAdminAuth }),
      // Phone sign-in: the client gets a Firebase ID token after the SMS code,
      // the plugin verifies it with Firebase Admin and opens a Better Auth
      // session. It finds the user through the `firebase` account row that
      // /phone/link creates.
      firebaseAuthPlugin({
        useClientSideTokens: true,
        firebaseAdminAuth: deps.firebaseAdminAuth,
        sessionExpiresInDays: SESSION_DAYS,
      }),
      // Links a verified phone to the signed-in user (see link-phone.plugin.ts).
      linkPhonePlugin({ firebaseAdminAuth: deps.firebaseAdminAuth }),
      // Asks for an authenticator code after every sign-in (see two-step.plugin.ts).
      ...twoStepPlugins({ webUrl: env.WEB_URL }),
    ],
    session: {
      expiresIn: 60 * 60 * 24 * SESSION_DAYS,
      updateAge: 60 * 60 * 24, // refresh once per day
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    advanced: {
      // The auth tables use uuid primary keys (Branch 6 generated them with the
      // same option). Without this, BetterAuth's default string ids would be
      // rejected by Postgres on the first sign-in.
      database: { generateId: 'uuid' },
      // For localhost dev: cookies work cross-port because they're host-only
      // on `localhost`. In production (app.example.com ↔ api.example.com),
      // set crossSubDomainCookies.domain to `.example.com`.
      defaultCookieAttributes: {
        sameSite: 'lax',
        secure: env.NODE_ENV === 'production',
        httpOnly: true,
      },
    },
  });
}

export const auth = createAuth({ firebaseAdminAuth });

export type Auth = typeof auth;
