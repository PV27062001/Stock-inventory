'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import { useInventory } from '@/firebase/firestore/use-inventory';
import { useDosesForDay, useMilkMonth, useMilkSettings } from '@/firebase/apps/use-doses';
import { usePowerCuts } from '@/components/app/use-power-cuts';
import { AREA_KEY, DEFAULT_AREA } from '@/lib/power-cuts';
import { slotsFor } from '@/lib/medicine-doses';
import { onReminderAction, remindersAvailable, scheduleReminders } from '@/lib/native';
import { dayKey, monthKey } from '@/lib/dates';
import { buildReminders, loadLate, loadReminderSettings, saveLate, REMINDERS_KEY, type ReminderSettings } from '@/lib/reminders';
import { logger } from '@/lib/logger';

/**
 * Keeps the phone's alarms in step with the data: medicine times, the milk default and planned power
 * cuts. Renders nothing. Mounted once in the root layout. Does nothing in a browser or an older app.
 *
 * Today's taken doses and today's milk come from Firestore's live on-device cache (read-your-writes),
 * so a Taken tapped here, or a change on another phone, re-arms at once — no separate note, no race
 * with a slow server read (spec 12 "One live source of truth").
 */
export function ReminderSync() {
  const router = useRouter();
  const { user, loading } = useAuthUser();
  const [available, setAvailable] = useState(false);
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [area, setArea] = useState(DEFAULT_AREA);
  // The day the alarms are built for; follows the clock so the app can sit open overnight.
  const [today, setToday] = useState(dayKey);

  useEffect(() => {
    remindersAvailable()
      .then(setAvailable)
      .catch((err) => logger.error('Reminders check failed', err));
  }, []);

  // Settings and area live in localStorage; re-read on return or when another tab changes them.
  useEffect(() => {
    const read = () => {
      setSettings(loadReminderSettings());
      try {
        setArea(localStorage.getItem(AREA_KEY) || DEFAULT_AREA);
      } catch {
        /* storage unavailable: default area */
      }
    };
    read();
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === REMINDERS_KEY || e.key === AREA_KEY) read();
    };
    const onFocus = () => {
      read();
      setToday((d) => (d === dayKey() ? d : dayKey()));
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('reminders-changed', read);
    window.addEventListener('focus', onFocus);
    const tick = setInterval(() => setToday((d) => (d === dayKey() ? d : dayKey())), 60_000);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('reminders-changed', read);
      window.removeEventListener('focus', onFocus);
      clearInterval(tick);
    };
  }, []);

  useEffect(() => {
    if (!available) return;
    return onReminderAction((e) => {
      // Only a path inside this app (never another site, a "//host" or a "javascript:" link).
      if (typeof e.url === 'string' && /^\/(?!\/)[\w\-/?=&%.]*$/.test(e.url)) router.push(e.url);
    });
  }, [available, router]);

  const uid = user?.uid;
  const { items } = useInventory();
  const { cuts } = usePowerCuts(available && Boolean(settings?.power.on));
  // Live household state (reflects this phone's own writes at once).
  const { doses: doseDocs } = useDosesForDay(available ? uid : undefined, today);
  const milkDays = useMilkMonth(available ? uid : undefined, monthKey(new Date(`${today}T00:00:00`)));
  const milkDefault = useMilkSettings(available ? uid : undefined)?.defaultLitres ?? null;

  const doses = useMemo(() => items.filter((i) => i.category === 'Medicine').flatMap(slotsFor), [items]);
  const takenIds = useMemo(() => doseDocs.map((d) => d.id).sort().join(','), [doseDocs]);
  const milkSavedToday = useMemo(() => milkDays.some((m) => m.id === today), [milkDays, today]);
  const key = useMemo(
    () =>
      JSON.stringify({
        settings,
        doses: doses.map((d) => [d.item.id, d.item.name, d.item.dosage, d.item.doseAmount, d.item.withFood, d.item.notes, d.time]),
        milkDefault,
        milkSavedToday,
        cuts,
        area,
        today,
        takenIds,
      }),
    [settings, doses, milkDefault, milkSavedToday, cuts, area, today, takenIds],
  );

  useEffect(() => {
    if (!available || loading) return;
    if (!uid) {
      // Signed out: clear what the previous account left on the phone, once.
      scheduleReminders([]).catch((err) => logger.error('Clearing reminders failed', err));
      return;
    }
    if (!settings) return;
    let live = true;
    // A short wait so a burst of changes (several taps) re-arms once, not many times.
    const t = setTimeout(async () => {
      if (!live) return;
      const now = new Date();
      const late = loadLate();
      const added: Record<string, number> = {};
      const list = buildReminders({
        settings,
        doses,
        milkDefault,
        powerCuts: cuts,
        area,
        now,
        takenDoseIds: new Set(takenIds ? takenIds.split(',') : []),
        milkSavedToday,
        late,
        onLate: (id, at) => {
          added[id] = at;
        },
      });
      try {
        await scheduleReminders(list);
        if (Object.keys(added).length) saveLate({ ...late, ...added });
      } catch (err) {
        logger.error('Scheduling reminders failed', err);
      }
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // key stands for the inputs; it changes exactly when they do
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [available, loading, uid, key]);

  return null;
}
