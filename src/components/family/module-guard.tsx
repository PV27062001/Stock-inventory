'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Lock, LayoutGrid } from 'lucide-react';
import { useFamily } from '@/hooks/use-family';
import { canOpen } from '@/lib/family';
import { moduleIdForPath } from '@/modules/module-paths';
import { getModule } from '@/modules/registry';

/**
 * Stage 2 enforcement. The launcher hides apps a profile can't open, but a profile could still reach
 * a locked app by typing its URL (or an old deep link). This runs for every signed-in route — it maps
 * the path to its app (`moduleIdForPath`) and, if the active profile can't open that app, shows a
 * "no access, ask the head" page instead of the app.
 *
 * This is UX enforcement for a shared device, NOT a security boundary: everyone is signed in as the
 * same account, so the real data boundary is Firestore rules + /api/access (family membership), not
 * this. With no profile set (`active` null), everything is allowed, exactly as before.
 */
export function ModuleGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { active } = useFamily();
  const moduleId = moduleIdForPath(pathname);

  if (active && moduleId && !canOpen(active, moduleId)) {
    const mod = getModule(moduleId);
    return <NoModuleAccess name={mod?.name ?? 'this app'} nameTa={mod?.nameTa} who={active.name} />;
  }
  return <>{children}</>;
}

function NoModuleAccess({ name, nameTa, who }: { name: string; nameTa?: string; who: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
      <div className="w-full max-w-sm space-y-5 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-tint text-tint-foreground">
          <Lock className="h-8 w-8" aria-hidden />
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">No access to {name}</h1>
          {nameTa && <p className="mt-1 text-sm text-muted-foreground">{nameTa} · அனுமதி இல்லை</p>}
        </div>
        <p className="rounded-2xl bg-card p-4 text-sm text-muted-foreground">
          <b className="text-foreground">{who}</b>, you don&apos;t have access to this app. Ask the family head to
          turn it on for you in <b className="text-foreground">Settings → Family</b>.
        </p>
        <Link
          href="/apps"
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-primary text-base font-semibold text-primary-foreground"
        >
          <LayoutGrid className="h-5 w-5" aria-hidden /> Back to apps · செயலிகளுக்கு
        </Link>
      </div>
    </main>
  );
}
