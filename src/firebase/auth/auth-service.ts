import { logger } from '@/lib/logger';

import { GoogleAuthProvider, signInWithPopup, signInWithRedirect, signInWithCredential, signOut as firebaseSignOut, setPersistence, browserLocalPersistence, UserCredential } from 'firebase/auth';
import { auth, firestore } from '@/firebase/setup';
import { clearIndexedDbPersistence, terminate } from 'firebase/firestore';
import { checkAccess, forgetAccess } from '@/lib/access';
import { isNativeApp } from '@/lib/native';
import { clearKirayabookCaches } from '@/firebase/kirayabook/firestore-service';
import { clearMoneyStore } from '@/lib/money-store';
import { clearInventoryKept } from '@/firebase/firestore/use-inventory';

const provider = new GoogleAuthProvider();

export class UnauthorizedEmailError extends Error {
  constructor(email?: string | null) {
    super(`${email || 'This account'} is not allowed to use this app.`);
    this.name = 'UnauthorizedEmailError';
  }
}

/** Rejects and signs out any account outside the allowlist. */
const enforceAllowlist = async (credential: UserCredential) => {
  const email = credential.user.email;
  if (!(await checkAccess(credential.user))) {
    await firebaseSignOut(auth);
    throw new UnauthorizedEmailError(email);
  }
};

/**
 * Initiates the Google Sign-In flow using a popup where possible.
 * Falls back to redirect if popups are blocked. Ensures token persistence is set to local.
 */
export const signInWithGoogle = async () => {
  // Ensure auth persistence so tokens are cached across sessions
  await setPersistence(auth, browserLocalPersistence);

  // Google blocks its sign-in page inside app WebViews, so the Android app signs in with
  // the native Google account picker and hands the ID token to the web Firebase SDK.
  if (isNativeApp()) {
    const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
    const result = await FirebaseAuthentication.signInWithGoogle();
    const idToken = result.credential?.idToken;
    if (!idToken) {
      throw new Error('Google sign-in did not return a token.');
    }
    const nativeCredential = await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
    await enforceAllowlist(nativeCredential);
    return;
  }

  let credential: UserCredential;
  try {
    // Try popup first (preferred UX). Some browsers/blockers may block popups,
    // so fall back to redirect if popup fails.
    credential = await signInWithPopup(auth, provider);
  } catch (popupError) {
    logger.warn('Popup sign-in failed, falling back to redirect:', popupError);
    await signInWithRedirect(auth, provider);
    return;
  }

  await enforceAllowlist(credential);
};

/** Household data kept on the phone: Money, medicines and stock, today's doses, late power reminders. */
const clearKeptHousehold = () => {
  clearMoneyStore();
  clearInventoryKept();
  forgetAccess();
  for (const k of ['money-cache-v1', 'inventory-cache-v1', 'doses-marked-v1', 'reminders-late-v1']) {
    try {
      localStorage.removeItem(k);
    } catch {
      /* storage unavailable */
    }
  }
};

/** Signs out, clears everything kept on the phone and reloads to `to` (the sign-in screen). */
export const signOut = async (to = '/login') => {
  // First, so the next account never sees this one's data even if a step below fails.
  clearKeptHousehold();
  try {
    await firebaseSignOut(auth);
    if (isNativeApp()) {
      // Also forget the native Google account so the picker shows again next time.
      const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
      await FirebaseAuthentication.signOut();
    }
    // Drop cached shop data so the next account never sees it.
    clearKirayabookCaches();
    // The database copy kept on the phone (IndexedDB) goes too. The database can't be used after
    // this, so the page reloads to the sign-in screen with a fresh one.
    await terminate(firestore);
    await clearIndexedDbPersistence(firestore).catch(() => {});
    if (typeof window !== 'undefined') window.location.replace(to);

  } catch (error) {
    logger.error("Error signing out", error);
    throw new Error("Sign-out failed. Please try again.");
  }
};
