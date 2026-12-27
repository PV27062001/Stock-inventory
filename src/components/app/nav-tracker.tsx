'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { recordPath } from '@/lib/nav-stack';

/** Records each screen in the in-app trail that the Back button reads (src/lib/nav-stack.ts). */
export function NavTracker() {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname) recordPath(pathname);
  }, [pathname]);
  return null;
}
