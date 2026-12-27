'use client';

import { ErrorScreen } from '@/components/app/error-screen';

/** Any screen that fails: the friendly error screen instead of "Application error" (spec 01 "Errors"). */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // reset() re-renders the screen; a full reload also picks up a newer build.
  return <ErrorScreen error={error} reset={() => window.location.reload()} />;
}
