'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronLeft, LayoutGrid, Settings, type LucideIcon } from 'lucide-react';
import { backTo, previousPath } from '@/lib/nav-stack';

/**
 * The one style for every top-bar button (SPEC §5 "Top-bar buttons"): 48px tall, a 24px icon AND a
 * word, so it is easy to see and to understand. On the light v3 top it is a soft grey pill; inside
 * the Ledger's green bar the re-pointed tokens and `.hdr-btn` rules in globals.css keep its white
 * outline. `danger` is red text for delete (solid white with red text in the Ledger).
 */
export const headerButtonClass = (danger = false) =>
  `hdr-btn inline-flex h-12 min-w-12 shrink-0 items-center justify-center gap-1.5 rounded-full pl-3 pr-4 text-base font-semibold transition-all active:scale-95 disabled:opacity-60 [&_svg]:h-6 [&_svg]:w-6 [&_svg]:shrink-0 ${
    danger ? 'hdr-btn-danger bg-destructive/10 text-destructive' : 'bg-secondary text-foreground'
  }`;

type HeaderButtonProps = {
  icon: LucideIcon;
  label: string;
  href?: string;
  onClick?: () => void;
  danger?: boolean;
  disabled?: boolean;
  title?: string;
};

export function HeaderButton({ icon: Icon, label, href, onClick, danger, disabled, title }: HeaderButtonProps) {
  const content = (
    <>
      <Icon aria-hidden />
      <span>{label}</span>
    </>
  );
  if (href) {
    return (
      <Link href={href} className={headerButtonClass(danger)} title={title}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={headerButtonClass(danger)} title={title}>
      {content}
    </button>
  );
}

/**
 * Always top-left. Goes one screen back when there is an in-app previous screen (and it is `href`,
 * when a fixed parent is given); otherwise it replaces this screen with `href`, or home. Never
 * pushes, so Back can't build a loop that the phone's back key then walks through.
 */
export function BackButton({ href }: { href?: string }) {
  const router = useRouter();
  const goBack = () => {
    const prev = previousPath();
    if (!href && prev) router.back();
    else backTo(router, href || '/');
  };
  return <HeaderButton icon={ChevronLeft} label="Back" onClick={goBack} />;
}

/** Top-left on every app's main screens (its home and bottom-nav tabs): back to the app launcher. */
export function AppsButton() {
  return <HeaderButton icon={LayoutGrid} label="Apps" href="/apps" />;
}

/** Always top-right on the main screens (the launcher, each app's home and every bottom-nav tab). */
export function SettingsButton() {
  return <HeaderButton icon={Settings} label="Settings" href="/settings" />;
}

/**
 * The one top bar for every screen (SPEC §5 Navigation). Row 1: the way out on the left (`nav`:
 * Back on inner screens, Apps on an app's main screens, nothing on the launcher), the screen's own
 * buttons on the right and, with `settings`, Settings last. Row 2: the title on its own line so long
 * names and several buttons always fit at phone width, with the Tamil subtitle under it and, with
 * `icon`, the app's icon in a soft tinted circle. `children` (such as filter chips) stay pinned
 * inside the bar. The bar is the page colour (light top); the Ledger's is green (globals.css).
 */
export function PageHeader({
  title,
  subtitle,
  backHref,
  nav = 'back',
  settings = false,
  actions,
  icon: Icon,
  className = '',
  children,
}: {
  title: string;
  subtitle?: string;
  backHref?: string;
  nav?: 'back' | 'apps' | 'none';
  settings?: boolean;
  actions?: React.ReactNode;
  icon?: LucideIcon;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <header className={`sticky top-0 z-20 bg-[hsl(var(--app-bar))] px-4 pb-3 pt-2 text-foreground ${className}`}>
      <div className="mx-auto max-w-md">
        {/* Row 1 holds only the way out and Settings, so it fits at 320px whatever the screen adds. */}
        {(nav !== 'none' || settings) && (
          <div className="flex min-h-12 items-center gap-2">
            {nav === 'back' && <BackButton href={backHref} />}
            {nav === 'apps' && <AppsButton />}
            {settings && (
              <div className="ml-auto">
                <SettingsButton />
              </div>
            )}
          </div>
        )}
        {/* Row 2: the title (truncates) and, on the right, the screen's own buttons (Setup, Add, Edit…).
            When they don't fit beside the title, the buttons wrap onto their own line. */}
        <div className={`flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 ${nav !== 'none' || settings ? 'mt-3' : ''}`}>
          {Icon && (
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-tint text-tint-foreground">
              <Icon className="h-6 w-6" aria-hidden />
            </span>
          )}
          <div className="min-w-[7rem] flex-1">
            <h1 className="truncate text-[1.75rem] font-semibold leading-tight tracking-tight">{title}</h1>
            {subtitle && <p className="truncate text-sm font-medium text-muted-foreground">{subtitle}</p>}
          </div>
          {actions && <div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
        {children && <div className="mt-3">{children}</div>}
      </div>
    </header>
  );
}
