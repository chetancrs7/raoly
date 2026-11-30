import type { BetterAuthPlugin } from 'better-auth';
import { APIError, createAuthEndpoint, sessionMiddleware } from 'better-auth/api';
import { setSessionCookie } from 'better-auth/cookies';
import type { Auth as FirebaseAdminAuth } from 'firebase-admin/auth';
import { z } from 'zod';

/** Same provider id the firebase-auth plugin uses for its `account` rows. */
export const FIREBASE_PROVIDER_ID = 'firebase';

export interface LinkPhoneOptions {
  firebaseAdminAuth: Pick<FirebaseAdminAuth, 'verifyIdToken'>;
}

/**
 * POST /api/auth/phone/link — attach a Firebase-verified phone number to the
 * *signed-in* user.
 *
 * better-auth-firebase-auth's `sign-in-with-phone` never looks at the current
 * session: for a phone token it finds or creates a user by a fallback email
 * (`${uid}@firebase.local`) and opens a session for *that* user, and it never
 * writes `user.phone_number`. Calling it from the settings page would create a
 * second user and replace the Google session.
 *
 * This endpoint does the linking instead: it sets phone_number /
 * phone_number_verified on the current user and links a `firebase` account row
 * to them. That row is exactly what the plugin's phone sign-in looks up first,
 * so a later phone sign-in resolves to the same user — no duplicate.
 */
export const linkPhonePlugin = ({ firebaseAdminAuth }: LinkPhoneOptions) =>
  ({
    id: 'link-phone',
    endpoints: {
      linkPhone: createAuthEndpoint(
        '/phone/link',
        {
          method: 'POST',
          use: [sessionMiddleware],
          body: z.object({ idToken: z.string().min(1) }),
        },
        async (ctx) => {
          const current = ctx.context.session;

          let uid: string;
          let phoneNumber: string | undefined;
          try {
            const decoded = await firebaseAdminAuth.verifyIdToken(ctx.body.idToken);
            uid = decoded.uid;
            phoneNumber = decoded.phone_number;
          } catch {
            throw new APIError('UNAUTHORIZED', { message: 'Firebase token verification failed' });
          }
          if (!phoneNumber) {
            throw new APIError('BAD_REQUEST', {
              message: 'Firebase token has no verified phone number',
            });
          }

          const { adapter, internalAdapter } = ctx.context;

          const owner = await adapter.findOne<{ id: string }>({
            model: 'user',
            where: [{ field: 'phoneNumber', value: phoneNumber }],
          });
          if (owner && owner.id !== current.user.id) {
            throw new APIError('CONFLICT', {
              message: 'This phone number is already linked to another account',
            });
          }

          // Same (providerId, accountId) key the firebase-auth plugin uses to
          // find a UID's owner on Better Auth 1.7.3+.
          const firebaseAccount = await internalAdapter.findAccountByKey({
            providerId: FIREBASE_PROVIDER_ID,
            accountId: uid,
          });
          if (firebaseAccount && firebaseAccount.userId !== current.user.id) {
            throw new APIError('CONFLICT', {
              message: 'This phone number is already linked to another account',
            });
          }
          if (!firebaseAccount) {
            await internalAdapter.linkAccount({
              providerId: FIREBASE_PROVIDER_ID,
              accountId: uid,
              userId: current.user.id,
            });
          }

          const user = await internalAdapter.updateUser(current.user.id, {
            phoneNumber,
            phoneNumberVerified: true,
          });

          // Refresh the cached session cookie so get-session reflects the new
          // number immediately instead of after the 5-minute cookie cache.
          await setSessionCookie(ctx, { session: current.session, user });

          return ctx.json({ phoneNumber, phoneNumberVerified: true });
        },
      ),
    },
  }) satisfies BetterAuthPlugin;
