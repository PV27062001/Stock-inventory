
'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import { ScreenSkeleton } from '@/components/ui/skeleton';
import { useAccess } from '@/lib/access';
import { NoAccess } from '@/components/Auth/no-access';
import { FamilyGate } from '@/components/family/family-gate';

/**
 * The one sign-in guard, used by src/app/(app)/layout.tsx for every signed-in screen: signed out goes
 * to /login; an account that is not in the family sees the NoAccess screen (it can read nothing, so it
 * stays signed in until it chooses to switch accounts). An allowed account goes through the FamilyGate.
 */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuthUser();
  const router = useRouter();
  const access = useAccess(user);

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace('/login');
  }, [loading, user, router]);

  if (loading || !user || access === 'checking') {
    return <ScreenSkeleton />;
  }
  if (access === 'denied') {
    return <NoAccess user={user} />;
  }
  return <FamilyGate>{children}</FamilyGate>;
}
