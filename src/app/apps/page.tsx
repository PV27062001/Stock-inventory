'use client';

import Link from 'next/link';
import { ArrowRight, Check, ChevronRight, Clock, Star } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { withAuth } from '@/components/Auth/with-auth';
import { useTodayStatus, type TodayStatus } from '@/components/apps/use-today-status';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import { useLanguage } from '@/hooks/use-language';
import { useStartPage } from '@/hooks/use-start-page';
import { MODULES, getModule } from '@/modules/registry';

const TA_DAYS = ['ஞாயிறு', 'திங்கள்', 'செவ்வாய்', 'புதன்', 'வியாழன்', 'வெள்ளி', 'சனி'];

const CHIP = {
  ok: 'bg-ok/15 text-ok',
  warn: 'bg-warn/15 text-warn',
  muted: 'bg-secondary text-muted-foreground',
};

/** Today's line on a tile: green = done, orange = still to do, grey = just information. */
function StatusChip({ status }: { status?: TodayStatus }) {
  if (!status) return <span className="h-8" aria-hidden />;
  return (
    <span className={`inline-flex max-w-full items-center gap-1 self-start rounded-full px-2.5 py-1 text-[0.9375rem] font-semibold ${CHIP[status.tone]}`}>
      {status.tone === 'warn' && <Clock className="h-4 w-4 shrink-0" aria-hidden />}
      <span className="truncate">{status.text}</span>
    </span>
  );
}

/**
 * The Apps launcher (SPEC §5 Navigation, level 1). The app that opens first is the big card on top
 * with one Open button; every other app is a tile with today's status, so you can see what needs
 * doing before opening anything.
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
      <PageHeader nav="none" settings title="Sri Amman" subtitle={greeting} />

      <div className="mx-auto max-w-md space-y-3 px-4 pb-8 pt-4">
        <p className="text-base font-medium text-muted-foreground">{date}</p>

        {first && (
          <section
            aria-label={`Opens first: ${first.name}`}
            className="space-y-3 rounded-[1.25rem] p-4 text-white shadow-elevated"
            style={{ backgroundColor: `hsl(var(${first.colorVar}))` }}
          >
            <p className="flex items-center gap-1.5 text-sm font-semibold text-white/90">
              <Star className="h-4 w-4 fill-current" aria-hidden /> Opens first · முதலில் திறக்கும்
            </p>
            <div className="flex items-center gap-3">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20">
                <first.icon className="h-8 w-8" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-2xl font-bold leading-tight">{first.name}</span>
                <span className="block truncate text-base text-white/90">{first.nameTa}</span>
              </span>
            </div>
            {status[first.id] && <p className="text-lg font-medium">{status[first.id]!.text}</p>}
            <Link
              href={first.homePath}
              className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-white text-xl font-bold shadow-sm transition-transform active:scale-[0.99] dark:bg-background"
              style={{ color: `hsl(var(${first.colorVar}))` }}
            >
              Open {first.name}
              <ArrowRight className="h-6 w-6" aria-hidden />
            </Link>
          </section>
        )}

        <ul className="grid grid-cols-2 gap-3">
          {others.map((m) => (
            <li key={m.id}>
              <Link
                href={m.homePath}
                aria-label={`${m.name}, ${m.nameTa}${status[m.id] ? `: ${status[m.id]!.text}` : ''}`}
                className="flex min-h-[9.5rem] flex-col gap-1.5 rounded-[1.125rem] border border-border bg-card p-3.5 shadow-soft transition-transform active:scale-[0.98]"
                style={{ borderTop: `5px solid hsl(var(${m.colorVar}))` }}
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-[0.875rem] text-white" style={{ backgroundColor: `hsl(var(${m.colorVar}))` }}>
                  <m.icon className="h-7 w-7" aria-hidden />
                </span>
                <span className="text-xl font-bold leading-tight">{m.name}</span>
                {/* Tamil names wrap rather than cut off, so they are always readable in full. */}
                <span className="break-words text-[0.9375rem] leading-snug text-muted-foreground">{m.nameTa}</span>
                <span className="mt-auto pt-1">
                  <StatusChip status={status[m.id]} />
                </span>
              </Link>
            </li>
          ))}
        </ul>

        <Link
          href="/settings#start-screen"
          className="flex min-h-14 items-center justify-center gap-1 rounded-2xl text-base font-semibold text-primary"
        >
          {first ? 'Change which app opens first' : 'Choose an app to open first'}
          <ChevronRight className="h-5 w-5" aria-hidden />
        </Link>
        {!first && loaded && (
          <p className="flex items-center justify-center gap-1.5 text-center text-base text-muted-foreground">
            <Check className="h-4 w-4" aria-hidden /> Now this Apps screen opens first.
          </p>
        )}
      </div>
    </main>
  );
}

export default withAuth(AppsPage);
