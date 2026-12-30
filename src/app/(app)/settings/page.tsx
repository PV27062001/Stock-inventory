'use client';

import { logger } from '@/lib/logger';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useLanguage } from '@/hooks/use-language';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Moon, User, Users, LogOut, ChevronRight, Bell, Check, LayoutGrid, AlarmClock, ShieldCheck, Volume2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useUser } from '@/firebase';
import { signOut } from '@/firebase/auth/auth-service';
import { useDarkMode } from '@/hooks/use-dark-mode';
import { useNotifications } from '@/hooks/use-notifications';
import { isSoundOn, setSoundOn, playTaskDone } from '@/lib/task-sound';
import { useStartPage, type StartPage } from '@/hooks/use-start-page';
import { MODULES } from '@/modules/registry';
import { PageHeader } from '@/components/ui/page-header';
import { IconBadge, pill } from '@/components/apps/shared';

const label = 'px-1 text-sm font-medium text-muted-foreground';
const group = 'divide-y divide-border overflow-hidden rounded-3xl bg-card';

function SettingsPage() {
  const { t, language, setLanguage } = useLanguage();
  const { user } = useUser();
  const { isDark, setDark } = useDarkMode();
  const { permission, requestPermission, enabled, setEnabled } = useNotifications();
  const [sound, setSound] = useState(true);
  useEffect(() => setSound(isSoundOn()), []);
  const { startPage, setStartPage } = useStartPage();

  // The launcher's "Opens first … Change" links here; the page renders after sign-in, so scroll then.
  useEffect(() => {
    if (window.location.hash === '#start-screen') {
      document.getElementById('start-screen')?.scrollIntoView({ block: 'start' });
    }
  }, []);

  const handleLogout = async () => {
    try {
      await signOut();
    } catch (err) {
      logger.error("Logout failed", err);
    }
  };

  return (
    <>
      <PageHeader title={t('settings')} />

      <main className="mx-auto max-w-2xl space-y-6 p-4 pb-10">
        {/* Language */}
        <section className="space-y-2">
          <h2 className={label}>{t('language')}</h2>
          <div className="flex gap-2" role="radiogroup" aria-label={t('language')}>
            {([['en', 'English'], ['ta', 'தமிழ்']] as const).map(([id, name]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={language === id}
                onClick={() => setLanguage(id)}
                className={cn(
                  'h-12 flex-1 rounded-full text-base font-semibold transition-colors',
                  language === id ? 'bg-tint text-tint-foreground' : 'bg-card text-foreground'
                )}
              >
                {name}
              </button>
            ))}
          </div>
        </section>

        {/* Profile */}
        <section className="space-y-2">
          <h2 className={label}>{t('profile')}</h2>
          <div className={group}>
            <div className="flex min-h-16 items-center gap-3 px-4 py-3">
              <IconBadge icon={User} tone="muted" />
              <p className="min-w-0 truncate text-base">{user?.email}</p>
            </div>
          </div>
        </section>

        {/* Start screen */}
        <section id="start-screen" className="scroll-mt-40 space-y-2">
          <h2 className={label}>Start screen · தொடக்கத் திரை</h2>
          <div className={group} role="radiogroup" aria-label="Start screen">
            {[
              { id: 'apps' as StartPage, label: 'Apps screen', note: 'All apps as icons', icon: LayoutGrid },
              ...MODULES.map((m) => ({ id: m.id as StartPage, label: m.name, note: m.description, icon: m.icon })),
            ].map((opt) => {
              const selected = startPage === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setStartPage(opt.id)}
                  className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left active:bg-secondary"
                >
                  <IconBadge icon={opt.icon} tone={selected ? 'tint' : 'muted'} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold">{opt.label}</span>
                    <span className="block truncate text-sm text-muted-foreground">{opt.note}</span>
                  </span>
                  {selected && <Check className="h-6 w-6 shrink-0 text-tint-foreground" aria-hidden />}
                </button>
              );
            })}
          </div>
        </section>

        {/* Options */}
        <section className="space-y-2">
          <h2 className={label}>Options · விருப்பங்கள்</h2>
          <div className={group}>
            <Link href="/settings/reminders" className="flex min-h-16 items-center gap-3 px-4 py-3 active:bg-secondary">
              <IconBadge icon={AlarmClock} tone="muted" />
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold">Reminders</span>
                <span className="block text-sm text-muted-foreground">நினைவூட்டல்</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
            </Link>

            <Link href="/settings/family" className="flex min-h-16 items-center gap-3 px-4 py-3 active:bg-secondary">
              <IconBadge icon={Users} tone="muted" />
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold">Family</span>
                <span className="block text-sm text-muted-foreground">குடும்பம் · members, invites & who can use each app</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
            </Link>

            <Link href="/setup" className="flex min-h-16 items-center gap-3 px-4 py-3 active:bg-secondary">
              <IconBadge icon={ShieldCheck} tone="muted" />
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold">Phone permissions</span>
                <span className="block text-sm text-muted-foreground">அனுமதிகள் · notifications, camera, alarms</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
            </Link>

            <div className="flex min-h-16 items-center gap-3 px-4 py-3">
              <IconBadge icon={Bell} tone="muted" />
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold">Notifications</span>
                <span className="block text-sm text-muted-foreground">Low-stock and reminder alerts</span>
              </span>
              {permission === 'granted' ? (
                <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="Notifications" />
              ) : (
                <Button onClick={requestPermission} className="h-12 rounded-full px-5 font-semibold">Enable</Button>
              )}
            </div>

            <div className="flex min-h-16 items-center gap-3 px-4 py-3">
              <IconBadge icon={Volume2} tone="muted" />
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold">Sound</span>
                <span className="block text-sm text-muted-foreground">ஒலி · a soft chime when a task is done</span>
              </span>
              <Switch
                checked={sound}
                onCheckedChange={(on) => {
                  setSound(on);
                  setSoundOn(on);
                  if (on) playTaskDone();
                }}
                aria-label="Sound"
              />
            </div>

            <div className="flex min-h-16 items-center gap-3 px-4 py-3">
              <IconBadge icon={Moon} tone="muted" />
              <span className="min-w-0 flex-1 text-base font-semibold">Dark mode</span>
              <Switch checked={isDark} onCheckedChange={setDark} aria-label="Dark mode" />
            </div>

          </div>
        </section>

        <button type="button" onClick={handleLogout} className={`${pill('outline', 'lg')} w-full !text-destructive`}>
          <LogOut className="h-5 w-5" aria-hidden />
          {t('logout')}
        </button>

        <div className="pb-6 text-center text-muted-foreground">
          <p className="text-base font-semibold">Veedu · வீடு</p>
          <p className="mt-2 text-xs">
            <Link href="/privacy" className="underline">Privacy Policy</Link>
            <span className="mx-2">·</span>
            <Link href="/terms" className="underline">Terms of Use</Link>
            <span className="mx-2">·</span>
            <Link href="/delete-account" className="underline">Delete account</Link>
          </p>
        </div>
      </main>
    </>
  );
}

export default SettingsPage;
