'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlarmClock, BatteryCharging, Bell, Camera, Check, ImageIcon, Layers, Maximize2, type LucideIcon } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { withAuth } from '@/components/Auth/with-auth';
import { BiLabel } from '@/components/apps/shared';
import { VeeduMark } from '@/components/app/veedu-mark';
import { reminderPermissions, remindersAvailable, requestReminderPermission, type ReminderPermissions } from '@/lib/native';
import { backTo } from '@/lib/nav-stack';
import { SETUP_KEY } from '@/lib/setup';
import { logger } from '@/lib/logger';


type Row = { key: keyof ReminderPermissions | 'photos'; icon: LucideIcon; en: string; ta: string; why: string };
const ROWS: Row[] = [
  { key: 'notifications', icon: Bell, en: 'Notifications', ta: 'அறிவிப்புகள்', why: 'Reminders for tablets, milk and power cuts' },
  { key: 'camera', icon: Camera, en: 'Camera', ta: 'கேமரா', why: 'Scan a barcode to add stock' },
  { key: 'exactAlarm', icon: AlarmClock, en: 'Ring on time', ta: 'சரியான நேரத்தில்', why: 'Reminders ring at the exact minute' },
  { key: 'fullScreen', icon: Maximize2, en: 'Full screen reminders', ta: 'முழுத்திரை நினைவூட்டல்', why: 'The reminder fills the screen, with sound' },
  { key: 'overApps', icon: Layers, en: 'Full screen while using the phone', ta: 'போன் பயன்படுத்தும் போதும்', why: 'Otherwise it shows as a small pop-up' },
  { key: 'battery', icon: BatteryCharging, en: 'Keep reminders on', ta: 'பேட்டரி சேமிப்பிலும்', why: 'So battery saver does not stop reminders' },
  { key: 'photos', icon: ImageIcon, en: 'Photos and files', ta: 'படங்கள், கோப்புகள்', why: 'You pick a photo when you need one; nothing to allow' },
];

/**
 * First-run setup (spec 01 "Setup"): every permission the app needs, one row each with why and a big
 * Allow, ticks as they are granted (re-read when the person comes back from a system page). Opens by
 * itself once after install (SetupPrompt), and from Settings → Phone permissions.
 */
function SetupPage() {
  const router = useRouter();
  const [inApp, setInApp] = useState<boolean | null>(null);
  const [perms, setPerms] = useState<ReminderPermissions | null>(null);

  const refresh = useCallback(async () => {
    const ok = await remindersAvailable();
    setInApp(ok);
    if (ok) setPerms(await reminderPermissions());
  }, []);

  useEffect(() => {
    refresh();
    // Coming back from a system settings page: read the permissions again.
    const onBack = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onBack);
    window.addEventListener('focus', refresh);
    return () => {
      document.removeEventListener('visibilitychange', onBack);
      window.removeEventListener('focus', refresh);
    };
  }, [refresh]);

  // Rows the installed APK can answer (older APKs don't report camera, battery or over other apps).
  const rows = ROWS.filter((r) => r.key === 'photos' || typeof perms?.[r.key] === 'boolean');
  const granted = (r: Row) => r.key === 'photos' || perms?.[r.key] === true;
  const ready = rows.filter(granted).length;

  const allow = async (r: Row) => {
    if (r.key === 'photos') return;
    try {
      await requestReminderPermission(r.key);
    } catch (e) {
      logger.error('Permission request failed', e);
    }
    setTimeout(refresh, 800);
  };

  const finish = () => {
    try {
      localStorage.setItem(SETUP_KEY, 'done');
    } catch {
      /* storage unavailable: it may open again next time */
    }
    backTo(router, '/apps');
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PageHeader title="Set up Veedu" subtitle="அமைப்பு · a few quick permissions" backHref="/apps" />
      <main className="mx-auto max-w-md space-y-4 px-4 pb-10 pt-2">
        <section className="flex items-center gap-4 rounded-3xl bg-card p-4">
          <VeeduMark size={56} />
          <div className="min-w-0">
            <p className="text-lg font-semibold leading-tight">Allow these once</p>
            <p className="text-sm text-muted-foreground">So reminders ring on time and the scanner works. ஒரு முறை அனுமதி கொடுத்தால் போதும்.</p>
          </div>
        </section>

        {inApp === false ? (
          <p className="rounded-3xl bg-card p-5 text-base text-muted-foreground">
            These are set in the Veedu app on the phone. Open Veedu on the phone to allow them.
          </p>
        ) : (
          <>
            {rows.length > 0 && (
              <div className="px-1">
                <div className="flex justify-between text-sm font-semibold">
                  <span>
                    {ready} of {rows.length} ready
                  </span>
                  <span className="text-muted-foreground">தயார்</span>
                </div>
                <div className="med-bar mt-2 h-2 overflow-hidden rounded-full bg-border">
                  <i className="bg-ok" style={{ width: `${(ready / rows.length) * 100}%` }} />
                </div>
              </div>
            )}
            <ul className="divide-y divide-border overflow-hidden rounded-3xl bg-card">
              {rows.map((r) => {
                const on = granted(r);
                const Icon = r.icon;
                return (
                  <li key={r.key} className="flex items-center gap-3 px-4 py-3.5">
                    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${on ? 'bg-background text-ok' : 'bg-tint text-tint-foreground'}`}>
                      {on ? <Check className="h-5 w-5" strokeWidth={2.6} aria-hidden /> : <Icon className="h-5 w-5" aria-hidden />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-semibold leading-tight">{r.en}</span>
                      <span className="block text-sm text-muted-foreground">{r.ta}</span>
                      <span className="block text-xs text-muted-foreground">{r.why}</span>
                    </span>
                    {on ? (
                      <span className="shrink-0 text-sm font-semibold text-ok">{r.key === 'photos' ? 'Ready' : 'Allowed'}</span>
                    ) : (
                      <button type="button" onClick={() => allow(r)} className="flex h-12 shrink-0 items-center rounded-full bg-primary px-5 text-base font-semibold text-primary-foreground active:scale-95">
                        <BiLabel en="Allow" ta="அனுமதி" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}

        <button type="button" onClick={finish} className="flex h-14 w-full items-center justify-center rounded-full bg-primary text-lg font-semibold text-primary-foreground active:scale-[0.98]">
          <BiLabel en={ready === rows.length || inApp === false ? 'Done' : 'Continue'} ta="சரி" />
        </button>
        {inApp !== false && ready < rows.length && (
          <button type="button" onClick={finish} className="flex h-12 w-full items-center justify-center text-base font-semibold text-muted-foreground">
            Later · Settings → Phone permissions
          </button>
        )}
      </main>
    </div>
  );
}

export default withAuth(SetupPage);
