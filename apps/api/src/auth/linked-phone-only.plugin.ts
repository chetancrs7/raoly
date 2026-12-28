import type { BetterAuthPlugin } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { z } from 'zod';

import { FIREBASE_PROVIDER_ID, type LinkPhoneOptions } from './link-phone.plugin';

const zBody = z.object({ idToken: z.string().min(1) });

/**
 * Phone sign-in only for numbers already linked with POST /phone/link.
 *
 * better-auth-firebase-auth's `sign-in-with-phone` creates a user
 * (`${uid}@firebase.local`, no name) for a number it doesn't know, so
 * someone who hadn't linked theirs would land in an empty second account.
 * This runs first and answers 404 instead. The SMS code was already checked
 * by then, so only the number's owner learns that it isn't linked.
 */
export const linkedPhoneOnlyPlugin = ({ firebaseAdminAuth }: LinkPhoneOptions) =>
  ({
    id: 'linked-phone-only',
    hooks: {
      before: [
        {
          matcher: (ctx) => ctx.path === '/firebase-auth/sign-in-with-phone',
          handler: createAuthMiddleware(async (ctx) => {
            const body = zBody.safeParse(ctx.body);
            if (!body.success)
              throw new APIError('BAD_REQUEST', { message: 'idToken is required' });

            let uid: string;
            try {
              uid = (await firebaseAdminAuth.verifyIdToken(body.data.idToken)).uid;
            } catch {
              throw new APIError('UNAUTHORIZED', { message: 'Firebase token verification failed' });
            }

            const { internalAdapter } = ctx.context;
            const account = await internalAdapter.findAccountByKey({
              providerId: FIREBASE_PROVIDER_ID,
              accountId: uid,
            });
            const owner = account && (await internalAdapter.findUserById(account.userId));
            if (!owner) {
              throw new APIError('NOT_FOUND', {
                message: 'This phone number is not linked to an account',
              });
            }
          }),
        },
      ],
    },
  }) satisfies BetterAuthPlugin;
