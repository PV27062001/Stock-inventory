'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import { useInventory } from '@/firebase/firestore/use-inventory';
import { getDosesForDay, getMilkMonth, getMilkSettings } from '@/firebase/apps/household';
import { usePowerCuts } from '@/components/app/use-power-cuts';
import { AREA_KEY, DEFAULT_AREA } from '@/lib/power-cuts';
import { slotsFor } from '@/lib/medicine-doses';
import { onReminderAction, remindersAvailable, scheduleReminders } from '@/lib/native';
import { dayKey, monthKey } from '@/lib/dates';
import { buildReminders, loadLate, loadReminderSettings, saveLate, REMINDERS_KEY, type ReminderSettings } from '@/lib/reminders';
import { logger } from '@/lib/logger';
import { HOUSEHOLD_CHANGED } from '@/lib/data-events';
import { takenToday } from '@/lib/dose-id';

// Last answer to "is today's milk saved?", used until the server answers.
let lastMilk: { date: string; saved: boolean } | null = null;
const milkSavedToday = (date: string, days: { id: string }[] | null) => {
  if (days) lastMilk = { date, saved: days.some((m) => m.id === date) };
  return lastMilk?.date === date && lastMilk.saved;
};

/**
 * Keeps the phone's alarms in step with the data: medicine times, the milk default and planned power cuts.
 * Renders nothing. Mounted once in the root layout. Does nothing in a browser or an older app.
 */
export function ReminderSync() {
  const router = useRouter();
  const { user, loading } = useAuthUser();
  const [available, setAvailable] = useState(false);
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [area, setArea] = useState(DEFAULT_AREA);
  const [milkDefault, setMilkDefault] = useState<number | null>(null);
  const [seen, setSeen] = useState(0); // bumped when the app returns, so taken doses and today's milk are re-read

  useEffect(() => {
    remindersAvailable()
      .then(setAvailable)
      .catch((err) => logger.error('Reminders check failed', err));
  }, []);

  // Settings and area live in localStorage; re-read when this page returns or another tab changes them.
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
    window.addEventListener('storage', onStorage);
    window.addEventListener('reminders-changed', read);
    const onFocus = () => {
      read();
      setSeen((n) => n + 1);
    };
    window.addEventListener('focus', onFocus);
    // A dose marked Taken, or today's milk saved, anywhere in the app: re-read today and re-arm, so
    // today's ring is skipped at once (it used to wait until the app came back to the front).
    const onHousehold = () => setSeen((n) => n + 1);
    window.addEventListener(HOUSEHOLD_CHANGED, onHousehold);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('reminders-changed', read);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener(HOUSEHOLD_CHANGED, onHousehold);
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
  useEffect(() => {
    if (!available || !uid) return;
    let live = true;
    getMilkSettings(uid)
      .then((m) => live && setMilkDefault(m?.defaultLitres ?? null))
      .catch((err) => logger.error('Reminders: milk settings failed', err));
    return () => {
      live = false;
    };
  }, [available, uid, seen]);

  const { items } = useInventory();
  // Only look up TNPDCL when this phone can ring a power reminder.
  const { cuts } = usePowerCuts(available && Boolean(settings?.power.on));

  const doses = useMemo(() => items.filter((i) => i.category === 'Medicine').flatMap(slotsFor), [items]);
  const key = useMemo(() => JSON.stringify({ settings, doses: doses.map((d) => [d.item.id, d.item.name, d.item.dosage, d.item.doseAmount, d.item.withFood, d.item.notes, d.time]), milkDefault, cuts, area, seen }), [settings, doses, milkDefault, cuts, area, seen]);

  useEffect(() => {
    if (!available || loading) return;
    if (!uid) {
      // Signed out: clear what the previous account left on the phone, once.
      scheduleReminders([]).catch((err) => logger.error('Clearing reminders failed', err));
      return;
    }
    if (!settings) return;
    let live = true;
    const t = setTimeout(async () => {
      const now = new Date();
      const today = dayKey(now);
      const late = loadLate();
      const added: Record<string, number> = {};
      // Today's state decides whether today's ring is skipped (null = use what this phone knows).
      const make = (doneDoses: string[] | null, milkDays: { id: string }[] | null) =>
        buildReminders({
          settings,
          doses,
          milkDefault,
          powerCuts: cuts,
          area,
          now,
          takenDoseIds: takenToday(today, doneDoses),
          milkSavedToday: milkSavedToday(today, milkDays),
          late,
          onLate: (id, at) => {
            added[id] = at;
          },
        });
      const send = async (list: ReturnType<typeof make>) => {
        try {
          await scheduleReminders(list);
          if (Object.keys(added).length) saveLate({ ...late, ...added });
        } catch (err) {
          logger.error('Scheduling reminders failed', err);
        }
      };
      // 1) At once, from what this phone knows: Taken tapped here and the last lists read. A weak
      //    signal never delays a Taken reaching the phone.
      if (!live) return;
      const quick = make(null, null);
      await send(quick);
      // 2) Again with today's state from the server (taken on another phone, milk saved
      //    elsewhere), only if that changes anything.
      const [doneDoses, milkDays] = await Promise.all([
        getDosesForDay(uid, today).then((d) => d.map((x) => x.id)).catch(() => null),
        getMilkMonth(uid, monthKey(now)).catch(() => null),
      ]);
      if (!live || (doneDoses === null && milkDays === null)) return;
      const fresh = make(doneDoses, milkDays);
      if (JSON.stringify(fresh) !== JSON.stringify(quick)) await send(fresh);
      // Short, so a Taken tap re-arms before the app can be closed and paused by Android.
    }, 400);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // key stands for the inputs; it changes exactly when they do
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [available, loading, uid, key]);

  return null;
}
