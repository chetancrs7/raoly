import { z } from 'zod';

import { zId, zIsoDateTime } from '../common';

/** What an email was for; a text enum, so new kinds need no migration. */
export const EMAIL_KINDS = ['test', 'digest', 'reminder', 'meeting-prep', 'other'] as const;
export const zEmailKind = z.enum(EMAIL_KINDS);
export type EmailKind = z.infer<typeof zEmailKind>;

/** Sends per user per clock hour, across every kind. */
export const EMAIL_RATE_LIMIT_PER_HOUR = 30;

/**
 * POST /email/send-test. `to` must be your connected Google address: the
 * test endpoint can't email anyone else.
 */
export const zSendTestEmailInput = z.strictObject({
  to: z.email().max(320),
  subject: z.string().trim().min(1).max(200).optional(),
});
export type SendTestEmailInput = z.infer<typeof zSendTestEmailInput>;

/** An email Gmail accepted, as logged. */
export const zEmailLogEntry = z.object({
  id: zId,
  to: z.string(),
  subject: z.string(),
  /** Gmail's message id. */
  providerMessageId: z.string(),
  kind: zEmailKind,
  sentAt: zIsoDateTime,
});
export type EmailLogEntry = z.infer<typeof zEmailLogEntry>;

/** POST /email/send-test's answer: the logged send. */
export const zEmailSendResult = zEmailLogEntry.omit({ kind: true });
export type EmailSendResult = z.infer<typeof zEmailSendResult>;
