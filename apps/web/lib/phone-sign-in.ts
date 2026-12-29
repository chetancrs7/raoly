import { FirebaseError } from 'firebase/app';
import {
  PhoneAuthProvider,
  RecaptchaVerifier,
  signInWithCredential,
  signInWithPhoneNumber,
  signOut as firebaseSignOut,
} from 'firebase/auth';

import { signInWithPhone } from './auth-client';
import { firebaseAuth } from './firebase';

/*
 * Phone sign-in, both steps. Import it lazily (await import) from the
 * sign-in pages: it brings in the Firebase SDK, which nobody using Google
 * needs to download.
 */

/** Sends the SMS and returns the id that the code is checked against. */
export async function sendSignInCode(phone: string, container: HTMLElement): Promise<string> {
  // Firebase requires a reCAPTCHA before it sends an SMS and refuses to render
  // twice into one element, so each attempt gets its own.
  const slot = container.appendChild(document.createElement('div'));
  const verifier = new RecaptchaVerifier(firebaseAuth, slot, { size: 'invisible' });
  try {
    return (await signInWithPhoneNumber(firebaseAuth, phone, verifier)).verificationId;
  } finally {
    verifier.clear();
    slot.remove();
  }
}

/** The code was right, but no account has this number. */
export class UnlinkedPhoneError extends Error {}

/**
 * Checks the code with Firebase, then opens a Raoly session with its token,
 * or with two-step sign-in on, gets as far as that second code.
 */
export async function signInWithCode(
  verificationId: string,
  code: string,
): Promise<'signed-in' | 'two-step'> {
  const { user } = await signInWithCredential(
    firebaseAuth,
    PhoneAuthProvider.credential(verificationId, code),
  );
  const idToken = await user.getIdToken();
  const { data, error } = await signInWithPhone({ idToken });
  // Better Auth owns the session; Firebase was only needed for the token.
  await firebaseSignOut(firebaseAuth);
  if (error) {
    if (error.status === 404) throw new UnlinkedPhoneError();
    throw new Error('Couldn’t sign you in. Try again.');
  }
  return data.twoFactorRedirect ? 'two-step' : 'signed-in';
}

const FIREBASE_MESSAGES: Record<string, string> = {
  'auth/invalid-phone-number': 'That doesn’t look like a phone number. Include the country code.',
  'auth/too-many-requests': 'Too many attempts. Wait a while, then try again.',
  'auth/quota-exceeded': 'No more codes can be sent today. Continue with Google instead.',
  'auth/billing-not-enabled': 'Text messages aren’t set up yet. Continue with Google instead.',
  'auth/operation-not-allowed': 'Text messages aren’t set up yet. Continue with Google instead.',
  'auth/invalid-verification-code': 'That code doesn’t match. Check it and try again.',
  'auth/code-expired': 'That code expired. Send a new one.',
  'auth/network-request-failed': 'No connection. Check your network and try again.',
};

/** What the code page shows for an error: some replace the whole card. */
export function phoneErrorKind(
  err: unknown,
): 'unlinked' | 'paused' | 'wrong' | 'expired' | 'other' {
  if (err instanceof UnlinkedPhoneError) return 'unlinked';
  if (!(err instanceof FirebaseError)) return 'other';
  switch (err.code) {
    case 'auth/too-many-requests':
      return 'paused';
    case 'auth/invalid-verification-code':
      return 'wrong';
    case 'auth/code-expired':
      return 'expired';
    default:
      return 'other';
  }
}

export function phoneErrorMessage(err: unknown): string {
  if (err instanceof FirebaseError) {
    return FIREBASE_MESSAGES[err.code] ?? 'Phone sign-in didn’t work. Try again.';
  }
  return err instanceof Error ? err.message : 'Phone sign-in didn’t work. Try again.';
}
