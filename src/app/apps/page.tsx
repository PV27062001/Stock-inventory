'use client';

import Link from 'next/link';
import { ArrowRight, ChevronRight, Star } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { withAuth } from '@/components/Auth/with-auth';
import { useTodayStatus, type TodayStatus } from '@/components/apps/use-today-status';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import { useLanguage } from '@/hooks/use-language';
import { useStartPage } from '@/hooks/use-start-page';
import { MODULES, getModule } from '@/modules/registry';

const TA_DAYS = ['ஞாயிறு', 'திங்கள்', 'செவ்வாய்', 'புதன்', 'வியாழன்', 'வெள்ளி', 'சனி'];

const TONE = {
  ok: { text: 'text-ok', dot: 'bg-ok' },
  warn: { text: 'text-warn', dot: 'bg-warn' },
  muted: { text: 'text-muted-foreground', dot: 'bg-muted-foreground/50' },
};

/** Today's line at the foot of a tile: a dot and the words, green = done, orange = still to do. */
function StatusLine({ status }: { status?: TodayStatus }) {
  return (
    <span className="mt-auto flex min-h-9 items-center gap-2 border-t border-border/70 pt-2 text-[0.9375rem] font-semibold leading-snug">
      {status && (
        <>
          <span className={`h-2 w-2 shrink-0 rounded-full ${TONE[status.tone].dot}`} aria-hidden />
          <span className={TONE[status.tone].text}>{status.text.replace(/^✓\s*/, '')}</span>
        </>
      )}
    </span>
  );
}

/** `--module-milk` → `--icon-milk`: the app colour tuned for icons on cards in each theme. */
const iconVar = (colorVar: string) => colorVar.replace('--module-', '--icon-');

/**
 * The Apps launcher (SPEC §5 Navigation, level 1), in the "Ink" style: one deep ink colour for the
 * bar and the opens-first card, app colours only as small accents. The opens-first app is one tap
 * (Open); every other app is a tile with today's status.
 */
function AppsPage() {
  const { t } = useLanguage();
  const { user } = useAuthUser();
  const { startPage, loaded } = useStartPage();
  const status = useTodayStatus();

  const firstName = user?.displayName?.split(' ')[0];
  const greeting = `${t('hello') || 'Hello'}${firstName ? `, ${firstName}` : ''}`;
  const now = new Date();
  const date = `${now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })} · ${TA_DAYS[now.getDay()]}`;
  const first = loaded && startPage !== 'apps' ? getModule(startPage) : undefined;
  const others = MODULES.filter((m) => m.id !== first?.id);

  return (
    <main className="min-h-screen bg-background text-foreground">
      <PageHeader nav="none" settings title="Sri Amman" subtitle={greeting} className="!shadow-none" />

      {/* The ink band continues under the header; the opens-first card sits half on it. */}
      <div className={`bg-[hsl(var(--app-bar))] px-4 pt-1 text-white ${first ? 'pb-14' : 'pb-4'}`}>
        <p className="mx-auto max-w-md text-base text-white/80">{date}</p>
      </div>

      <div className={`mx-auto max-w-md space-y-3 px-4 pb-8 ${first ? '-mt-11' : 'pt-4'}`}>
        {first && (
          <section
            aria-label={`Opens first: ${first.name}`}
            className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[hsl(222_26%_22%)] to-[hsl(222_32%_13%)] p-4 pl-5 text-white shadow-[0_14px_30px_-12px_rgba(10,15,30,0.55)] dark:from-[hsl(224_20%_20%)] dark:to-[hsl(224_24%_15%)]"
            style={{ '--c': `var(${first.colorVar})` } as React.CSSProperties}
          >
            <span className="absolute inset-y-0 left-0 w-[5px] bg-[hsl(var(--c))]" aria-hidden />
            <first.icon className="pointer-events-none absolute -right-6 -top-5 h-36 w-36 text-white/[0.08]" aria-hidden />
            <p className="relative flex items-center gap-1.5 text-sm font-semibold tracking-wide text-white/90">
              <Star className="h-4 w-4 fill-[hsl(45_95%_62%)] text-[hsl(45_95%_62%)]" aria-hidden /> Opens first · முதலில் திறக்கும்
            </p>
            <div className="relative mt-3 flex items-center gap-3">
              <span className="flex h-[3.25rem] w-[3.25rem] shrink-0 items-center justify-center rounded-2xl bg-[hsl(var(--c))] shadow-sm">
                <first.icon className="h-7 w-7" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-2xl font-bold leading-tight tracking-tight">{first.name}</span>
                <span className="block truncate text-[0.9375rem] text-white/85">{first.nameTa}</span>
              </span>
            </div>
            <p className="relative mt-3 min-h-6 text-[1.0625rem] text-white/95">{status[first.id]?.text.replace(/^✓\s*/, '') ?? ''}</p>
            <Link
              href={first.homePath}
              className="relative mt-3 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-white text-[1.1875rem] font-bold text-[hsl(222_30%_15%)] shadow-sm transition-transform active:scale-[0.99]"
            >
              Open {first.name}
              <ArrowRight className="h-5 w-5" aria-hidden />
            </Link>
          </section>
        )}

        <ul className="grid grid-cols-2 gap-3">
          {others.map((m) => (
            <li key={m.id} className="flex">
              <Link
                href={m.homePath}
                aria-label={`${m.name}, ${m.nameTa}${status[m.id] ? `: ${status[m.id]!.text.replace(/^✓\s*/, '')}` : ''}`}
                className="flex min-h-[9.5rem] w-full flex-col gap-1 rounded-[1.375rem] border border-border/80 bg-card p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_6px_16px_-8px_rgba(16,24,40,0.10)] transition-transform active:scale-[0.98] dark:shadow-none"
                style={{ '--c': `var(${iconVar(m.colorVar)})` } as React.CSSProperties}
              >
                <span className="mb-1.5 flex h-[2.875rem] w-[2.875rem] items-center justify-center rounded-[0.95rem] bg-[hsl(var(--c)/0.12)] text-[hsl(var(--c))] dark:bg-[hsl(var(--c)/0.18)]">
                  <m.icon className="h-6 w-6" aria-hidden />
                </span>
                <span className="text-[1.1875rem] font-bold leading-tight tracking-tight">{m.name}</span>
                {/* Tamil names wrap rather than cut off, so they are always readable in full. */}
                <span className="break-words pb-1 text-sm leading-snug text-muted-foreground">{m.nameTa}</span>
                <StatusLine status={status[m.id]} />
              </Link>
            </li>
          ))}
        </ul>

        <Link
          href="/settings#start-screen"
          className="flex min-h-14 items-center justify-center gap-1 rounded-2xl text-base font-semibold text-foreground/75"
        >
          {first ? 'Change which app opens first' : 'Choose an app to open first'}
          <ChevronRight className="h-5 w-5" aria-hidden />
        </Link>
      </div>
    </main>
  );
}

export default withAuth(AppsPage);
