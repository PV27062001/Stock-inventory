'use client';

import { VeeduMark } from '@/components/app/veedu-mark';
import { Skeleton } from '@/components/ui/skeleton';

/** Full-screen loader: the Veedu logo with the light hopping window to window, and the name. */
export function BrandLoader({ label }: { label?: string }) {
  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center gap-5 bg-background">
      <VeeduMark mode="loop" size={112} />
      <div className="px-6 text-center">
        <p className="text-2xl font-extrabold tracking-tight text-foreground">Veedu</p>
        <p className="mt-0.5 text-sm font-semibold text-muted-foreground">வீடு</p>
      </div>
      {label && <p className="text-sm text-muted-foreground">{label}</p>}
    </div>
  );
}

/** Compact loader inside a page section: a shimmer skeleton of the content, not a spinning icon. */
export function DataLoader({ label }: { label?: string }) {
  return (
    <div className="space-y-3 py-2" role="status" aria-label={label ?? 'Loading'}>
      <Skeleton className="h-24 rounded-2xl" />
      <Skeleton className="h-14 rounded-2xl" />
      <Skeleton className="h-14 rounded-2xl" />
      {label && <span className="sr-only">{label}</span>}
    </div>
  );
}
