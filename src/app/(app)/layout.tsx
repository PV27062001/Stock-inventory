'use client';

import { AuthGate } from '@/components/Auth/with-auth';

/**
 * Every signed-in screen lives in this group (spec 01 "One sign-in guard"): the guard runs once here
 * instead of on each page, so no screen can be left unguarded. URLs don't change: (app) is not part
 * of the path. Only /login, the API routes and the error pages are outside it.
 */
export default function SignedInLayout({ children }: { children: React.ReactNode }) {
  return <AuthGate>{children}</AuthGate>;
}
