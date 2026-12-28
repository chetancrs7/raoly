import type { BetterAuthPlugin } from 'better-auth';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { twoFactor } from 'better-auth/plugins/two-factor';
import { z } from 'zod';

/** The web page that asks for the code after sign-in. */
export const TWO_STEP_PAGE = '/login/two-step';

/** Endpoints of the library this app doesn't use: they'd show the secret again, or text codes. */
export const TWO_STEP_DISABLED_PATHS = [
  '/two-factor/get-totp-uri',
  '/two-factor/send-otp',
  '/two-factor/verify-otp',
];

/**
 * Endpoints that set a session cookie for someone already signed in, or who
 * has just given their code. Any other endpoint that opens a session is
 * treated as a sign-in, so a sign-in method added later asks for the code
 * without being listed anywhere.
 */
const NOT_A_SIGN_IN = [
  '/get-session',
  '/update-session',
  '/update-user',
  '/phone/link',
  '/two-factor/',
];

const MAX_FAILURES = 10;
const LOCK_MINUTES = 15;

const zCode = z.object({ code: z.string().trim().min(1) });

interface TwoFactorRow {
  id: string;
  verified: boolean | null;
  failedVerificationCount: number | null;
  lockedUntil: Date | null;
}

const isSignIn = (path: string | undefined) =>
  !NOT_A_SIGN_IN.some((p) => (p.endsWith('/') ? path?.startsWith(p) : path === p));

/**
 * Two-step sign-in with a 6-digit code from an authenticator app (the
 * iPhone's Passwords app, for one), built on Better Auth's two-factor plugin.
 *
 * The plugin makes and checks the codes, but asks for one only after
 * password, username and its own phone sign-in. Raoly has none of those:
 * Google and Firebase phone sign-in would walk past it. So its step runs
 * here after every sign-in, and after Google, which is a page load and not a
 * fetch, the browser is sent to the page that asks for the code.
 *
 * The plugin also lets any open session turn two-step sign-in off, since
 * there is no password to ask for. Here that takes a code as well.
 */
export function twoStepPlugins({ webUrl }: { webUrl: string }) {
  const base = twoFactor({ issuer: 'Raoly', allowPasswordless: true });
  const [challenge] = base.hooks.after;

  const twoStep = {
    ...base,
    hooks: {
      after: [
        {
          matcher: (ctx: { path?: string }) => isSignIn(ctx.path),
          // Ends the new session, clears its cookies and starts a challenge,
          // when the user has two-step sign-in on and doesn't trust this device.
          handler: challenge.handler,
        },
      ],
    },
  };

  const guard = {
    id: 'two-step-guard',
    hooks: {
      before: [
        {
          // Checking a code while signed in is only for setting it up. Once
          // on, it would let an open session guess codes without limit.
          matcher: (ctx) =>
            ctx.path === '/two-factor/verify-totp' || ctx.path === '/two-factor/verify-backup-code',
          handler: createAuthMiddleware(async (ctx) => {
            const session = await getSessionFromCtx(ctx);
            if (!session) return;
            const row = await ctx.context.adapter.findOne<TwoFactorRow>({
              model: 'twoFactor',
              where: [{ field: 'userId', value: session.user.id }],
            });
            if (row?.verified) {
              throw new APIError('BAD_REQUEST', {
                code: 'ALREADY_SIGNED_IN',
                message: 'You are already signed in',
              });
            }
          }),
        },
        {
          matcher: (ctx) =>
            ctx.path === '/two-factor/disable' || ctx.path === '/two-factor/generate-backup-codes',
          handler: createAuthMiddleware(async (ctx) => {
            const session = await getSessionFromCtx(ctx);
            if (!session) throw new APIError('UNAUTHORIZED', { message: 'Unauthorized' });
            const body = zCode.safeParse(ctx.body);
            if (!body.success) throw new APIError('BAD_REQUEST', { message: 'code is required' });
            const { code } = body.data;

            const { adapter } = ctx.context;
            const row = await adapter.findOne<TwoFactorRow>({
              model: 'twoFactor',
              where: [{ field: 'userId', value: session.user.id }],
            });
            if (!row?.verified) {
              throw new APIError('BAD_REQUEST', { message: 'Two-step sign-in is off' });
            }
            const where = [{ field: 'id', value: row.id }];
            const locked = row.lockedUntil !== null;
            if (row.lockedUntil && row.lockedUntil > new Date()) {
              throw new APIError('TOO_MANY_REQUESTS', {
                code: 'ACCOUNT_TEMPORARILY_LOCKED',
                message: 'Too many wrong codes. Try again later.',
              });
            }

            // The plugin's own checks, called directly so no hook runs again.
            const verify = /^\d{6}$/.test(code)
              ? base.endpoints.verifyTOTP
              : base.endpoints.verifyBackupCode;
            try {
              await verify({
                ...ctx,
                method: 'POST',
                body: { code },
                asResponse: false,
                returnHeaders: false,
              });
            } catch (err) {
              // Shares the sign-in's count, so neither gives extra guesses.
              const failures = locked ? 1 : (row.failedVerificationCount ?? 0) + 1;
              await adapter.update({
                model: 'twoFactor',
                where,
                update: {
                  failedVerificationCount: failures,
                  lockedUntil:
                    failures >= MAX_FAILURES
                      ? new Date(Date.now() + LOCK_MINUTES * 60 * 1000)
                      : null,
                },
              });
              throw err;
            }
            await adapter.update({
              model: 'twoFactor',
              where,
              update: { failedVerificationCount: 0, lockedUntil: null },
            });
          }),
        },
      ],
      after: [
        {
          matcher: (ctx) => ctx.path === '/callback/:id',
          handler: createAuthMiddleware((ctx) => {
            const returned = ctx.context.returned as { twoFactorRedirect?: boolean } | undefined;
            if (returned?.twoFactorRedirect) throw ctx.redirect(`${webUrl}${TWO_STEP_PAGE}`);
            return Promise.resolve();
          }),
        },
        {
          // Turning it off forgets every trusted device, not only this one:
          // turned on again later, each asks for a code.
          matcher: (ctx) => ctx.path === '/two-factor/disable',
          handler: createAuthMiddleware(async (ctx) => {
            const userId = ctx.context.newSession?.user.id;
            if (!userId) return;
            await ctx.context.adapter.deleteMany({
              model: 'verification',
              where: [
                { field: 'value', value: userId },
                { field: 'identifier', operator: 'starts_with', value: 'trust-device-' },
              ],
            });
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;

  // The guard comes second: it reads what the challenge answered.
  return [twoStep, guard] as const;
}
