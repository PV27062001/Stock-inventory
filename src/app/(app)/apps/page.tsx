'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, ChevronRight, Lock, Settings } from 'lucide-react';
import { HeaderButton } from '@/components/ui/page-header';
import { pill } from '@/components/apps/shared';
import { useTodayStatus } from '@/components/apps/use-today-status';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import { useFamily } from '@/hooks/use-family';
import { canOpen } from '@/lib/family';
import { useLanguage } from '@/hooks/use-language';
import { useStartPage } from '@/hooks/use-start-page';
import { MODULES, getModule } from '@/modules/registry';

const TA_DAYS = ['ஞாயிறு', 'திங்கள்', 'செவ்வாய்', 'புதன்', 'வியாழன்', 'வெள்ளி', 'சனி'];

const TONE_TEXT = {
  ok: 'text-ok',
  warn: 'text-warn',
  muted: 'text-muted-foreground',
};

/** `--module-milk` → `--icon-milk`: the app colour tuned for icons in each theme. */
const iconVar = (colorVar: string) => colorVar.replace('--module-', '--icon-');

/** A round, softly tinted icon circle in the app's own colour. */
function AppCircle({ colorVar, icon: Icon, size }: { colorVar: string; icon: React.ComponentType<{ className?: string }>; size: 'sm' | 'lg' }) {
  const v = iconVar(colorVar);
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full ${size === 'lg' ? 'h-[60px] w-[60px]' : 'h-10 w-10'}`}
      style={{ color: `hsl(var(${v}))`, backgroundColor: `hsl(var(${v}) / 0.14)` }}
      aria-hidden
    >
      <Icon className={size === 'lg' ? 'h-7 w-7' : 'h-5 w-5'} />
    </span>
  );
}

const clean = (text: string) => text.replace(/^✓\s*/, '');

/**
 * The Apps launcher (SPEC §5 Navigation, level 1), v3 look: a greeting, a Today card of what is left,
 * then the apps as round tinted icons. The opens-first app is one tap (Open).
 */
function AppsPage() {
  const { t } = useLanguage();
  const { user } = useAuthUser();
  const { startPage, loaded } = useStartPage();
  const status = useTodayStatus();
  const { active } = useFamily();

  const firstName = user?.displayName?.split(' ')[0];
  // The phone's clock, read after the first paint: the server renders in UTC, so a greeting worked
  // out there says "morning" while the phone (India) says "afternoon" and React rejects the page.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);
  const hour = now?.getHours() ?? -1;
  const hello = hour < 0 ? 'Hello' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const greeting = `${hello}${firstName ? `, ${firstName}` : ''}`;
  const date = now ? `${now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })} · ${TA_DAYS[now.getDay()]}` : ' ';
  const firstMod = loaded && startPage !== 'apps' ? getModule(startPage) : undefined;
  // Respect the active profile's access: don't feature, list in To-do, or open an app it can't use.
  const first = firstMod && canOpen(active, firstMod.id) ? firstMod : undefined;
  const others = MODULES.filter((m) => m.id !== first?.id);
  const todo = MODULES.filter((m) => status[m.id]?.tone === 'warn' && canOpen(active, m.id));

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto flex max-w-md justify-end px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <HeaderButton icon={Settings} label={t('settings') || 'Settings'} href="/settings" />
      </div>

      <div className="mx-auto max-w-md space-y-5 px-4 pb-8 pt-3">
        <header>
          <p className="text-sm font-medium text-muted-foreground">{date}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">{greeting}</h1>
        </header>

        {first && (
          <section aria-label={`Opens first: ${first.name}`} className="rounded-3xl bg-card p-4">
            <p className="text-sm font-medium text-muted-foreground">Opens first · முதலில் திறக்கும்</p>
            <div className="mt-3 flex items-center gap-3">
              <AppCircle colorVar={first.colorVar} icon={first.icon} size="lg" />
              <span className="min-w-0">
                <span className="block truncate text-2xl font-semibold leading-tight">{first.name}</span>
                <span className="block truncate text-base text-muted-foreground">{first.nameTa}</span>
              </span>
            </div>
            <p className="mt-3 min-h-6 text-base text-foreground">{status[first.id] ? clean(status[first.id]!.text) : ''}</p>
            <Link href={first.homePath} className={`${pill('filled', 'lg')} mt-3 w-full`}>
              Open {first.name}
              <ArrowRight className="h-5 w-5" aria-hidden />
            </Link>
          </section>
        )}

        <section aria-label="Today" className="rounded-3xl bg-card px-4 py-2">
          <div className="flex items-center justify-between py-2.5">
            <h2 className="text-base font-semibold">
              Today <span className="font-normal text-muted-foreground">· இன்று செய்ய</span>
            </h2>
            <span className={`rounded-lg bg-background px-2.5 py-1 text-sm font-semibold ${todo.length ? 'text-warn' : 'text-ok'}`}>
              {todo.length ? `${todo.length} left` : 'All done'}
            </span>
          </div>
          {todo.length === 0 ? (
            <p className="flex min-h-14 items-center gap-3 pb-2 text-base font-medium text-muted-foreground">
              <Check className="h-5 w-5 text-ok" aria-hidden />
              Nothing left for today
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {todo.map((m) => (
                <li key={m.id} className="flex min-h-16 items-center gap-3 py-2">
                  <AppCircle colorVar={m.colorVar} icon={m.icon} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-medium text-warn">{clean(status[m.id]!.text)}</span>
                    <span className="block truncate text-sm text-muted-foreground">{m.name} · {m.nameTa}</span>
                  </span>
                  <Link
                    href={m.homePath}
                    aria-label={`Open ${m.name}`}
                    className="inline-flex h-12 shrink-0 items-center justify-center rounded-full bg-primary px-5 text-base font-semibold text-primary-foreground transition-transform active:scale-[0.98]"
                  >
                    Open
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <h2 className="text-base font-semibold">
          Apps <span className="font-normal text-muted-foreground">· செயலிகள்</span>
        </h2>
        <ul className="grid grid-cols-3 gap-x-2 gap-y-5">
          {others.map((m) => {
            const s = status[m.id];
            // Apps this profile can't use stay visible but locked (so they know to ask), not opened.
            if (active && !canOpen(active, m.id)) {
              return (
                <li key={m.id} className="flex">
                  <div className="flex w-full flex-col items-center gap-1 text-center opacity-55" aria-label={`${m.name} — no access`}>
                    <span className="relative">
                      <AppCircle colorVar={m.colorVar} icon={m.icon} size="lg" />
                      <span className="absolute -right-0.5 -top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-background text-muted-foreground ring-1 ring-border">
                        <Lock className="h-3.5 w-3.5" aria-hidden />
                      </span>
                    </span>
                    <span className="mt-1 text-base font-semibold leading-tight">{m.name}</span>
                    <span className="break-words text-sm leading-snug text-muted-foreground">{m.nameTa}</span>
                    <span className="min-h-5 text-sm font-medium leading-snug text-muted-foreground">No access</span>
                  </div>
                </li>
              );
            }
            return (
              <li key={m.id} className="flex">
                <Link
                  href={m.homePath}
                  aria-label={`${m.name}, ${m.nameTa}${s ? `: ${clean(s.text)}` : ''}`}
                  className="flex w-full flex-col items-center gap-1 text-center transition-transform active:scale-[0.97]"
                >
                  <AppCircle colorVar={m.colorVar} icon={m.icon} size="lg" />
                  <span className="mt-1 text-base font-semibold leading-tight">{m.name}</span>
                  {/* Tamil names wrap rather than cut off, so they are always readable in full. */}
                  <span className="break-words text-sm leading-snug text-muted-foreground">{m.nameTa}</span>
                  <span className={`min-h-5 text-sm font-medium leading-snug ${s ? TONE_TEXT[s.tone] : ''}`}>{s ? clean(s.text) : ''}</span>
                </Link>
              </li>
            );
          })}
        </ul>

        <Link href="/settings#start-screen" className="flex min-h-14 items-center justify-center gap-1 text-base font-semibold text-primary">
          {first ? 'Change which app opens first' : 'Choose an app to open first'}
          <ChevronRight className="h-5 w-5" aria-hidden />
        </Link>
      </div>
    </main>
  );
}

export default AppsPage;
