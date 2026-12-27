'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import { reminderPermissions, remindersAvailable } from '@/lib/native';
import { SETUP_KEY } from '@/lib/setup';

/**
 * Opens the setup screen (/setup) once after install, in the Android app, after sign-in, when a
 * permission is still missing. After Done or Later it never opens by itself again (Settings →
 * Phone permissions opens it any time).
 */
export function SetupPrompt() {
  const { user } = useAuthUser();
  const pathname = usePathname();
  const router = useRouter();
  const checked = useRef(false);

  useEffect(() => {
    if (checked.current || !user || !pathname || ['/setup', '/login', '/'].includes(pathname)) return;
    checked.current = true;
    (async () => {
      try {
        if (localStorage.getItem(SETUP_KEY)) return;
      } catch {
        return;
      }
      if (!(await remindersAvailable())) return;
      const p = await reminderPermissions();
      const missing = [p.notifications, p.exactAlarm, p.fullScreen, p.overApps, p.camera, p.battery].some((v) => v === false);
      if (missing) router.push('/setup');
    })();
  }, [user, pathname, router]);

  return null;
}
