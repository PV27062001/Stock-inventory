
'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import { ScreenSkeleton } from '@/components/ui/skeleton';
import { useAccess } from '@/lib/access';
import { signOut } from '@/firebase/auth/auth-service';

/**
 * The one sign-in guard, used by src/app/(app)/layout.tsx for every signed-in screen: signed out goes
 * to /login, an account that is not allowed is signed out. Shows the brand loader meanwhile.
 */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuthUser();
  const router = useRouter();
  const access = useAccess(user);
  const allowed = access === 'allowed';

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    // Catches the redirect sign-in flow, which can't be checked at call time.
    if (access === 'denied') {
      signOut('/login?denied=1')
        .catch(() => {})
        .finally(() => router.replace('/login?denied=1'));
    }
  }, [loading, user, access, router]);

  if (loading) {
    return <ScreenSkeleton />;
  }

  if (!user || !allowed) {
    // Redirecting to sign-in: keep the loader up instead of a blank screen.
    return <ScreenSkeleton />;
  }

  return <>{children}</>;
}
