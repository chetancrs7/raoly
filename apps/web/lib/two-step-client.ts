import type { BetterAuthClientPlugin } from 'better-auth/client';

/** What the API answers to a sign-in that still needs the code. */
export interface TwoStepRedirect {
  twoFactorRedirect?: boolean;
}

interface TwoStepError {
  code?: string;
  message?: string;
}

/**
 * Typed client actions for two-step sign-in (API: auth/two-step.plugin.ts).
 * Better Auth's own `twoFactorClient` doesn't know that turning it off and
 * making new backup codes take a code here.
 */
export const twoStepClientPlugin = () =>
  ({
    id: 'two-step',
    getActions: ($fetch) => ({
      twoStep: {
        /** A new secret and backup codes. Nothing is on until `confirm`. */
        start: () =>
          $fetch<{ totpURI: string; backupCodes: string[] }, TwoStepError>('/two-factor/enable', {
            method: 'POST',
            body: {},
          }),
        /** Turns it on with a first code. */
        confirm: (code: string) =>
          $fetch<unknown, TwoStepError>('/two-factor/verify-totp', {
            method: 'POST',
            body: { code },
          }),
        /** Finishes a sign-in, with a code from the app or a backup code. */
        signIn: (data: { code: string; backup: boolean; trustDevice: boolean }) =>
          $fetch<unknown, TwoStepError>(
            data.backup ? '/two-factor/verify-backup-code' : '/two-factor/verify-totp',
            {
              method: 'POST',
              body: { code: data.code, trustDevice: data.trustDevice },
            },
          ),
        newBackupCodes: (code: string) =>
          $fetch<{ backupCodes: string[] }, TwoStepError>('/two-factor/generate-backup-codes', {
            method: 'POST',
            body: { code },
          }),
        turnOff: (code: string) =>
          $fetch<unknown, TwoStepError>('/two-factor/disable', { method: 'POST', body: { code } }),
      },
    }),
  }) satisfies BetterAuthClientPlugin;

export const LOCKED_CODE = 'ACCOUNT_TEMPORARILY_LOCKED';

/** Any error of the calls above, as a sentence. */
export function twoStepErrorMessage(error: { status?: number; code?: string }): string {
  if (error.code === LOCKED_CODE) return 'Too many wrong codes. Wait 15 minutes, then try again.';
  if (error.code === 'INVALID_CODE') return 'That code doesn’t match. Check it and try again.';
  if (error.code === 'INVALID_BACKUP_CODE') {
    return 'That backup code doesn’t work. Each one can be used once.';
  }
  if (error.status === 429) return 'Too many tries. Wait a few seconds, then try again.';
  return 'Couldn’t check the code. Try again.';
}
