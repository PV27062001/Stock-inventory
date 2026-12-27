'use client';

import { useEffect } from 'react';
import { RefreshCw } from 'lucide-react';
import { VeeduMark } from '@/components/app/veedu-mark';
import { BiLabel } from '@/components/apps/shared';
import { isStaleBuildError, reloadForNewBuild } from '@/lib/stale-build';
import { logger } from '@/lib/logger';

/**
 * Shown instead of Next.js's raw "Application error": a calm screen with a big Reload, and the
 * error text in small print so it can be reported. An old-build error reloads by itself once.
 */
export function ErrorScreen({ error, reset }: { error: Error & { digest?: string }; reset?: () => void }) {
  useEffect(() => {
    logger.error('Screen failed', error);
    if (isStaleBuildError(error)) reloadForNewBuild();
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-background px-6 text-center text-foreground">
      <VeeduMark size={80} />
      <div>
        <p className="text-2xl font-semibold">Something went wrong</p>
        <p className="mt-1 text-base text-muted-foreground">ஏதோ தவறு நடந்தது · Tap Reload to try again.</p>
      </div>
      <button
        type="button"
        onClick={() => (reset ? reset() : window.location.reload())}
        className="flex h-14 w-full max-w-xs items-center justify-center gap-2 rounded-full bg-primary text-lg font-semibold text-primary-foreground active:scale-[0.98]"
      >
        <RefreshCw className="h-5 w-5" aria-hidden /> <BiLabel en="Reload" ta="மீண்டும்" />
      </button>
      <button type="button" onClick={() => window.location.assign('/apps')} className="h-12 text-base font-semibold text-primary">
        Go to Home
      </button>
      <p className="max-w-xs break-words text-xs text-muted-foreground">
        {error.name}: {error.message?.slice(0, 160)}
        {error.digest ? ` · ${error.digest}` : ''}
      </p>
    </div>
  );
}
