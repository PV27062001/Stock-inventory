'use client';

import { VeeduMark } from '@/components/app/veedu-mark';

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

/** Compact loader inside a page section: the small logo with the hopping light, and a label. */
export function DataLoader({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12" role="status">
      <VeeduMark mode="loop" size={56} />
      {label && <p className="text-sm text-muted-foreground">{label}</p>}
    </div>
  );
}
