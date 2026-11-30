import { z } from 'zod';

import { zId, zIsoDateTime } from '../common';

// Mirrors the subset of BetterAuth's session payload that consumer code uses
// (web header, future guard typing). BetterAuth stays the source of truth.

export const zAuthUser = z.object({
  id: zId,
  email: z.email(),
  name: z.string(),
  image: z.url().nullable(),
  emailVerified: z.boolean(),
  phoneNumber: z.string().nullable(),
  phoneNumberVerified: z.boolean(),
});
export type AuthUser = z.infer<typeof zAuthUser>;

export const zAuthSession = z.object({
  user: zAuthUser,
  session: z.object({
    id: zId,
    expiresAt: zIsoDateTime,
  }),
});
export type AuthSession = z.infer<typeof zAuthSession>;
