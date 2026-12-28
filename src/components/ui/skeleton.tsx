import { cn } from '@/lib/utils';

/**
 * One shimmering placeholder block (Facebook-style loading). Replaces the old spinning icon, so a
 * screen that is still loading shows the SHAPE of its content filling in, not a logo. The shimmer is
 * `.sk-shimmer` in globals.css and stops under `prefers-reduced-motion`. Build loading states from
 * this and the presets below — never hand-roll another loader.
 */
function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('sk-shimmer rounded-md', className)} {...props} />;
}

/** A soft card-shaped placeholder (a tappable row, a summary card). */
function SkeletonCard({ className }: { className?: string }) {
  return <Skeleton className={cn('h-16 rounded-2xl', className)} />;
}

/**
 * The generic "content is loading" block used inside a screen (below its header): one big card and a
 * few rows. `LoadingNote` renders this, so every screen gets it for free.
 */
function ContentSkeleton({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('mx-auto max-w-md space-y-3 px-4 pb-8 pt-2', className)} role="status" aria-label="Loading">
      <Skeleton className="h-28 rounded-3xl" />
      {Array.from({ length: rows }).map((_, i) => (
        <SkeletonCard key={i} />
      ))}
      <span className="sr-only">Loading…</span>
    </div>
  );
}

/** A full-screen placeholder (header row + content), shown while the app decides what to render. */
function ScreenSkeleton() {
  return (
    <div className="min-h-screen bg-background" role="status" aria-label="Loading">
      <div className="mx-auto max-w-md px-4 pt-3">
        <div className="flex items-center justify-between py-2">
          <Skeleton className="h-11 w-24 rounded-full" />
          <Skeleton className="h-11 w-24 rounded-full" />
        </div>
        <Skeleton className="mt-3 h-8 w-44 rounded-lg" />
      </div>
      <ContentSkeleton />
    </div>
  );
}

export { Skeleton, SkeletonCard, ContentSkeleton, ScreenSkeleton };
