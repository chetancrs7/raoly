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

/** Checks the code with Firebase, then opens a Raoly session with its token. */
export async function signInWithCode(verificationId: string, code: string): Promise<void> {
  const { user } = await signInWithCredential(
    firebaseAuth,
    PhoneAuthProvider.credential(verificationId, code),
  );
  const idToken = await user.getIdToken();
  const { error } = await signInWithPhone({ idToken });
  // Better Auth owns the session; Firebase was only needed for the token.
  await firebaseSignOut(firebaseAuth);
  if (error) {
    throw new Error(
      error.status === 404
        ? 'This number isn’t linked to an account. Sign in with Google, then link it in Settings.'
        : 'Couldn’t sign you in. Try again.',
    );
  }
}

const FIREBASE_MESSAGES: Record<string, string> = {
  'auth/invalid-phone-number': 'That doesn’t look like a phone number. Include the country code.',
  'auth/too-many-requests': 'Too many attempts. Wait a while, then try again.',
  'auth/quota-exceeded': 'No more codes can be sent today. Continue with Google instead.',
  'auth/billing-not-enabled': 'Text messages aren’t set up yet. Continue with Google instead.',
  'auth/operation-not-allowed': 'Text messages aren’t set up yet. Continue with Google instead.',
  'auth/invalid-verification-code': 'That code isn’t right. Check it and try again.',
  'auth/code-expired': 'That code expired. Send a new one.',
  'auth/network-request-failed': 'No connection. Check your network and try again.',
};

export function phoneErrorMessage(err: unknown): string {
  if (err instanceof FirebaseError) {
    return FIREBASE_MESSAGES[err.code] ?? 'Phone sign-in didn’t work. Try again.';
  }
  return err instanceof Error ? err.message : 'Phone sign-in didn’t work. Try again.';
}
