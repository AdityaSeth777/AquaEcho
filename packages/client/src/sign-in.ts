import { FirebaseError } from 'firebase/app';

const WORDS: Record<string, string> = {
  'auth/invalid-credential': 'That email and password do not match. Check both and try again.',
  'auth/email-already-in-use': 'That email already has an account. Sign in instead.',
  'auth/weak-password': 'Use at least 8 characters for your password.',
  'auth/network-request-failed': 'You appear to be offline. Check your connection and try again.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes, or reset your password.',
  'auth/popup-blocked': 'Your browser blocked the sign-in window. Allow pop-ups for this site and try again.',
};
/** Runs a sign-in step with plain-language errors. Resolves to false if the person closed the window. */
export const explainSignIn = async (fn: () => Promise<unknown>) => {
  try { await fn(); } catch (e) {
    if (e instanceof FirebaseError) {
      if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return false;
      throw new Error(WORDS[e.code] ?? 'Sign-in did not work. Try again.');
    }
    throw e;
  }
  return true;
};

