'use client';

import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { auth } from '@/firebase/setup';

/**
 * Who may use the app is decided on the server (/api/access; the family's emails are never in the
 * app's code). An account once allowed is remembered on this phone, so the app opens at once and
 * offline. If the server can't be reached the app opens anyway: the database rules still let only
 * the family's accounts read or write anything.
 */
const KEY = 'access-v1';

const remembered = (uid: string) => {
  try {
    return localStorage.getItem(KEY) === uid;
  } catch {
    return false;
  }
};

export async function checkAccess(user: User): Promise<boolean> {
  if (remembered(user.uid)) return true;
  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/access', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
    if (res.status === 403) return false;
    if (res.ok) {
      try {
        localStorage.setItem(KEY, user.uid);
      } catch {
        /* storage unavailable: asked again next time */
      }
    }
    return true;
  } catch {
    return true; // offline: the database rules still protect the data
  }
}

export const forgetAccess = () => {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable */
  }
};

/** 'checking' until known; a remembered account is 'allowed' at once. */
export function useAccess(user: User | null): 'checking' | 'allowed' | 'denied' {
  const [state, setState] = useState<{ uid: string; allowed: boolean } | null>(null);
  useEffect(() => {
    if (!user || remembered(user.uid)) return;
    let live = true;
    checkAccess(user).then((allowed) => live && setState({ uid: user.uid, allowed }));
    return () => {
      live = false;
    };
  }, [user]);
  if (!user) return 'checking';
  if (remembered(user.uid)) return 'allowed';
  if (state?.uid !== user.uid) return 'checking';
  return state.allowed ? 'allowed' : 'denied';
}

/** fetch for the app's own API routes: adds the sign-in token they require. */
export async function apiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = await auth.currentUser?.getIdToken().catch(() => null);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return fetch(url, { ...init, headers });
}
