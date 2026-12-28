import { z } from 'zod';

const KEY = 'raoly:phone-code';

const zPendingCode = z.object({
  phone: z.string(),
  verificationId: z.string(),
  sentAt: z.number(),
});
export type PendingCode = z.infer<typeof zPendingCode>;

/**
 * The code on its way, handed from /login to /login/code. Session storage: it
 * survives a reload and goes with the tab. Useless without the SMS itself.
 */
export function savePendingCode(pending: PendingCode) {
  sessionStorage.setItem(KEY, JSON.stringify(pending));
}

export function clearPendingCode() {
  sessionStorage.removeItem(KEY);
}

/** The stored JSON as it is: a stable value for useSyncExternalStore. */
export function readPendingCode(): string | null {
  return sessionStorage.getItem(KEY);
}

export function parsePendingCode(raw: string | null): PendingCode | null {
  if (!raw) return null;
  try {
    return zPendingCode.parse(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** "+230 5123-4567" → "+23051234567"; null when it can't be an international number. */
export function normalizePhone(input: string): string | null {
  const phone = input.replace(/[\s().-]/g, '');
  return /^\+[1-9]\d{6,14}$/.test(phone) ? phone : null;
}

/** "+23051234567" → "+230 •••• ••67". */
export function maskPhone(phone: string): string {
  return `${phone.slice(0, 4)} •••• ••${phone.slice(-2)}`;
}
