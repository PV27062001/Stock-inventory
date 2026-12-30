// Terms of Use + Privacy Policy acceptance. The app must not be entered until it is accepted.
// Enforcement is the local flag (gates the login button and the in-app ConsentGate); the Firestore
// write is a per-account audit trail of who accepted which version and when.
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { firestore } from '@/firebase/setup';

/** Bump this (with LEGAL_UPDATED in legal-meta.ts) when the terms change — everyone re-accepts. */
export const TOS_VERSION = '2026-12-30';

const KEY = 'veedu-tos-v1';

/** Has this device accepted the current terms version? */
export function hasAcceptedTos(): boolean {
  try {
    return localStorage.getItem(KEY) === TOS_VERSION;
  } catch {
    return false;
  }
}

/** Remember acceptance on this device (the gate reads this). */
export function acceptTosLocal(): void {
  try {
    localStorage.setItem(KEY, TOS_VERSION);
  } catch {
    /* storage unavailable: the gate will ask again, which is the safe side */
  }
}

/**
 * Record acceptance for the signed-in account in Firestore (users/{uid}.tos), so it is tracked
 * centrally, not only on the device. Best-effort: if it is offline or the write is refused, the
 * local flag still gates entry, and the write retries next launch.
 */
export async function recordTosAcceptance(uid: string): Promise<void> {
  if (!uid) return;
  try {
    await setDoc(
      doc(firestore, 'users', uid),
      { tos: { version: TOS_VERSION, acceptedAt: serverTimestamp() } },
      { merge: true },
    );
  } catch {
    /* offline or rules: local acceptance already gates entry */
  }
}
