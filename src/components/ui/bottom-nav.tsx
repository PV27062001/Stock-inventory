'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { moduleIdForPath } from '@/modules/module-paths';
import { getModule } from '@/modules/registry';

/** The current app's tabs from the registry (SPEC §5 Navigation). Apps without tabs have no bottom nav. */
export function BottomNav() {
  const pathname = usePathname();
  const navItems = getModule(moduleIdForPath(pathname))?.tabs;

  if (!pathname || !navItems?.length) {
    return null;
  }

  return (
    <nav id="app-bottom-nav" className="fixed bottom-0 left-1/2 z-40 w-full max-w-md -translate-x-1/2 bg-card pb-[env(safe-area-inset-bottom)]">
      {/* Material 3 navigation bar (as in GPay / Google apps): 64px tall, 24px icons, each item an
          equal-width tap target with side gutters. Flat soft grey in v3; the Ledger keeps its white
          bar with a shadow (globals.css). */}
      <div className="flex items-stretch h-16 px-3">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link key={item.href} href={item.href} className="flex flex-1 flex-col items-center justify-center gap-1 text-muted-foreground transition-colors hover:text-foreground">
              {/* Active indicator: the app's soft tint behind the icon. */}
              <span className="relative flex h-8 w-16 items-center justify-center rounded-full">
                {isActive && <span className="nav-pill absolute inset-0 rounded-full bg-tint" aria-hidden />}
                <item.icon className={`relative h-6 w-6 ${isActive ? 'text-tint-foreground' : ''}`} />
              </span>
              <span className={`text-xs font-semibold ${isActive ? 'text-foreground' : ''}`}>
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
