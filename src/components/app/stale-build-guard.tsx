'use client';

import { useEffect } from 'react';
import { isStaleBuildError, reloadForNewBuild } from '@/lib/stale-build';

/** Catches old-build errors outside any screen (e.g. opening the next screen) and reloads once. */
export function StaleBuildGuard() {
  useEffect(() => {
    const onError = (e: ErrorEvent) => isStaleBuildError(e.error ?? e.message) && reloadForNewBuild();
    const onRejection = (e: PromiseRejectionEvent) => isStaleBuildError(e.reason) && reloadForNewBuild();
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);
  return null;
}
