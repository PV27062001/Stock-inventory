'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Bell, BellOff, Check, ChevronRight, List, Plus } from 'lucide-react';
import { ModuleHeader } from '@/components/ui/module-header';
import { BiLabel, ErrorNote, LoadingNote, useUndo } from '@/components/apps/shared';
import { DoneScreen } from '@/components/apps/feedback';
import { Capsule, RoundCheck, TOD_ICON, TimeSheet, capsuleIndex } from '@/components/medicines/parts';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import { useInventory } from '@/firebase/firestore/use-inventory';
import { getDosesForDay, markDoseTaken, unmarkDose, doseId } from '@/firebase/apps/household';
import { hasKeptDoses, keptTaken } from '@/lib/dose-id';
import { dayKey } from '@/lib/dates';
import { perDay, slotsFor, todOf, type Slot } from '@/lib/medicine-doses';
import { TIMES_OF_DAY, TOD, bucketOf, clockLabel, clocksFrom, doseAmountOf, foodText, tabletWord, timesOfDayOf, type TimeOfDay } from '@/lib/medicine-times';
import { loadReminderSettings, saveReminderSettings } from '@/lib/reminders';
import { logger } from '@/lib/logger';
import type { InventoryItem } from '@/types';

/** "Buy soon" shows when a medicine has this many days of tablets or fewer. */
const BUY_SOON_DAYS = 7;

const clock = () => new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
const takenTime = (v: unknown) => {
  const d = (v as { toDate?: () => Date })?.toDate?.();
  return d ? d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '';
};
/** "08:00" → "0800", the slot form the reminder's Taken link uses. */
const hhmm = (t?: string) => (t ? t.replace(':', '').padStart(4, '0') : null);
/** The time of day a dose belongs to: from the medicine's times of day, else from its clock time. */

/** This phone's muted clock times (Ring the phone off), from the reminder settings. */
function useMuted() {
  const [muted, setMuted] = useState<string[]>([]);
  const read = useCallback(() => setMuted(loadReminderSettings().medicine.muted ?? []), []);
  useEffect(() => {
    read();
    window.addEventListener('reminders-changed', read);
    return () => window.removeEventListener('reminders-changed', read);
  }, [read]);
  const save = (next: string[]) => {
    const s = loadReminderSettings();
    saveReminderSettings({ ...s, medicine: { ...s.medicine, muted: next } });
    window.dispatchEvent(new Event('reminders-changed'));
    setMuted(next);
  };
  return { muted, save };
}

const LINK_WAIT_MS = 1500;

function MedicinesPage() {
  const { user } = useAuthUser();
  const router = useRouter();
  const params = useSearchParams();
  const { items, loading: itemsLoading, updateItem, adjustQuantity } = useInventory();
  // Follows the clock: the screen can stay open overnight while the app sits in the background.
  const [today, setToday] = useState(dayKey);
  useEffect(() => {
    const check = () => setToday((d) => (d === dayKey() ? d : dayKey()));
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    const t = setInterval(check, 60_000);
    return () => {
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
      clearInterval(t);
    };
  }, []);
  // Dose id → time it was taken ('' when not known).
  // Today's ticks open at once from the last list kept on the phone, then refresh quietly.
  const [taken, setTaken] = useState<Map<string, string>>(() => keptTaken(today));
  const [dosesLoading, setDosesLoading] = useState(() => !hasKeptDoses(today));
  // The reminder's Taken link waits for the fresh list, so a tablet is never counted off twice.
  const [dosesFresh, setDosesFresh] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ title: string; detail?: string } | null>(null);
  const [sheet, setSheet] = useState<TimeOfDay | null>(null);
  const { show, bar } = useUndo();
  const { muted, save: saveMuted } = useMuted();
  // The Taken link last handled, so each new one (Morning, later Night) is handled once.
  const handledLink = useRef<string | null>(null);
  const fetchedFor = useRef<string | null>(null);
  const [linkWaitOver, setLinkWaitOver] = useState(false);

  const medicines = useMemo(
    () => items.filter((i) => i.category === 'Medicine').sort((a, b) => a.name.localeCompare(b.name)),
    [items]
  );
  const clocks = useMemo(() => clocksFrom(medicines), [medicines]);
  const slots = useMemo(() => medicines.flatMap(slotsFor).filter((s) => s.time), [medicines]);
  const noTime = medicines.filter((m) => !timesOfDayOf(m).length);
  // Undo runs later, so it must read the tablet count as it is then.
  const medicinesRef = useRef(medicines);
  medicinesRef.current = medicines;

  const loadDoses = useCallback(async () => {
    if (!user) return;
    setDosesFresh(false);
    if (!hasKeptDoses(today)) {
      setTaken(keptTaken(today));
      setDosesLoading(true);
    }
    setError('');
    try {
      const doses = await getDosesForDay(user.uid, today);
      if (today !== dayKey()) return; // the day changed while reading: the new day's read decides
      setTaken(new Map(doses.map((d) => [d.id, takenTime((d as { takenAt?: unknown }).takenAt)])));
      setDosesFresh(true);
    } catch (e) {
      logger.error('Loading doses failed', e);
      setError("Today's doses could not be loaded. Check the internet connection.");
    } finally {
      setDosesLoading(false);
    }
  }, [user, today]);
  useEffect(() => {
    loadDoses();
  }, [loadDoses]);

  const setLocal = (ids: string[], time: string | null) =>
    setTaken((prev) => {
      const next = new Map(prev);
      for (const id of ids) {
        if (time === null) next.delete(id);
        else next.set(id, time);
      }
      return next;
    });
  const isTaken = (s: Slot) => taken.has(doseId(today, s.item.id, s.slot));

  /** Take or undo doses. Taking counts the tablets off the stock (½, 1 or 2); undoing puts them back. */
  const setDoses = async (list: Slot[], take: boolean): Promise<boolean> => {
    if (!user || !list.length) return false;
    const ids = list.map((s) => doseId(today, s.item.id, s.slot));
    setBusy(true);
    setError('');
    setLocal(ids, take ? clock() : null);
    try {
      // Every mark first and together: each is remembered on the phone at once, so the alarm sync
      // hears "all taken" straight away instead of one save after another (spec 12).
      const results = await Promise.allSettled(list.map((s) => {
        const dose = { itemId: s.item.id, date: today, slot: s.slot };
        return take ? markDoseTaken(user.uid, dose) : unmarkDose(user.uid, dose);
      }));
      // Stock changes only for marks that were saved, added on the server to its own count (never
      // overwritten with a count kept on the phone), so Undo puts back exactly what was taken.
      const failed: string[] = [];
      for (let i = 0; i < list.length; i++) {
        if (results[i].status === 'rejected') {
          failed.push(ids[i]);
          continue;
        }
        const item = medicinesRef.current.find((m) => m.id === list[i].item.id) ?? list[i].item;
        const n = doseAmountOf(item);
        adjustQuantity(item.id, take ? -n : n).catch((err) => logger.error('Changing the tablet count failed', err));
      }
      if (failed.length) {
        logger.error('Saving dose failed', results.find((r) => r.status === 'rejected'));
        setLocal(failed, take ? null : '');
        setError('That was not saved. Check the internet connection and tap again.');
        return false;
      }
      return true;
    } finally {
      setBusy(false);
    }
  };

  const toggleOne = async (s: Slot) => {
    if (busy) return;
    const take = !isTaken(s);
    if (await setDoses([s], take)) {
      show(`${s.item.name} ${take ? 'taken' : 'not taken'}`, async () => {
        await setDoses([s], !take);
      }, take ? 'எடுத்தேன்' : undefined);
    }
  };

  // Deep link from the reminder's Taken (spec 12): /medicines?taken=all&tod=<m|a|e|n> marks every tablet
  // of that time of day (one reminder per time of day); /medicines?taken=<medicineId>&slot=<HHMM>
  // (reminders made before 27 Dec) marks that one tablet.
  const linkId = params?.get('taken');
  const linkSlot = params?.get('slot');
  const linkTod = params?.get('tod');
  useEffect(() => {
    const link = linkId ? `${linkId}|${linkSlot}|${linkTod}` : null;
    if (!link) handledLink.current = null;
    if (!link || handledLink.current === link || !user || itemsLoading) return;
    // A new link always acts on a fresh list of today's doses (never a kept or old one), and on
    // today's date even if the screen was left open overnight.
    if (today !== dayKey()) {
      setToday(dayKey()); // today's doses are then re-read, and this runs again
      return;
    }
    if (fetchedFor.current !== link) {
      fetchedFor.current = link;
      setLinkWaitOver(false);
      loadDoses();
      // A weak signal must not hold up a Taken: after 1.5 s the list kept on the phone is used.
      setTimeout(() => setLinkWaitOver(true), LINK_WAIT_MS);
      return;
    }
    if (!dosesFresh && !linkWaitOver) return;
    handledLink.current = link;
    const atTime = (x: Slot) => (linkTod ? todOf(x) === linkTod : hhmm(x.time) === linkSlot || x.slot === linkSlot);
    const due = slots.filter((x) => atTime(x) && (linkId === 'all' || x.item.id === linkId));
    (async () => {
      if (!due.length) setError('That reminder no longer matches a medicine time. Tick the tablets below.');
      if (due.length) {
        const left = due.filter((x) => !isTaken(x));
        const ok = !left.length || (await setDoses(left, true));
        const title = due.length === 1 ? `${due[0].item.name} taken` : `${due.length} tablets taken`;
        if (ok) setDone({ title, detail: left.length ? `${clockLabel(linkTod ? clocks[linkTod as TimeOfDay] ?? due[0].time! : due[0].time!)} · ${clock()}` : 'Already marked today' });
      }
      router.replace('/medicines');
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkId, linkSlot, linkTod, user, itemsLoading, dosesFresh, linkWaitOver, slots, taken, today]);

  // Today's doses grouped by time of day, in order.
  const groups = useMemo(
    () =>
      TIMES_OF_DAY.map((k) => ({ k, rows: slots.filter((s) => todOf(s) === k) })).filter((g) => g.rows.length),
    [slots]
  );
  const next = groups.find((g) => g.rows.some((s) => !isTaken(s)));
  const total = slots.length;
  const takenCount = slots.filter(isTaken).length;

  const takeAll = async (k: TimeOfDay) => {
    if (busy) return;
    const list = (groups.find((g) => g.k === k)?.rows ?? []).filter((s) => !isTaken(s));
    if (await setDoses(list, true)) {
      setDone({ title: `${TOD[k].en} tablets taken`, detail: `${TOD[k].ta} · ${clock()}` });
      show(`${TOD[k].en} tablets taken`, async () => {
        await setDoses(list, false);
      }, 'எடுத்தேன்');
    }
  };

  const daysLeft = (m: InventoryItem) => Math.floor(Math.max(0, m.quantity ?? 0) / perDay(m));
  const low = medicines.filter((m) => timesOfDayOf(m).length && daysLeft(m) <= BUY_SOON_DAYS).sort((a, b) => daysLeft(a) - daysLeft(b));

  /** Move one time of day to a new clock time for every medicine at that time (and keep today's ticks). */
  const saveTime = async (k: TimeOfDay, newClock: string, ring: boolean) => {
    const old = clocks[k];
    try {
      for (const m of medicinesRef.current) {
        const tods = timesOfDayOf(m);
        if (!tods.includes(k)) continue;
        const times = tods.map((t) => (t === k ? newClock : m.timesOfDay?.length && m.reminderTimes?.[tods.indexOf(t)] ? m.reminderTimes[tods.indexOf(t)] : clocks[t]));
        await updateItem(m.id, { timesOfDay: tods, reminderTimes: times, dosage: tods.length, dailyAlert: true });
        // A dose already ticked today stays ticked under its new time.
        const oldSlot = m.reminderTimes?.find((t) => todOf({ item: m, slot: t, time: t, sortKey: t }) === k);
        if (user && oldSlot && oldSlot !== newClock && taken.has(doseId(today, m.id, oldSlot))) {
          await markDoseTaken(user.uid, { itemId: m.id, date: today, slot: newClock });
          await unmarkDose(user.uid, { itemId: m.id, date: today, slot: oldSlot });
        }
      }
      saveMuted([...muted.filter((t) => t !== old && t !== newClock), ...(ring ? [] : [newClock])]);
      await loadDoses();
      setSheet(null);
      show(ring ? `${TOD[k].en} reminder at ${clockLabel(newClock)}` : `${TOD[k].en} reminder off`, async () => {
        await saveTime(k, old, !muted.includes(old));
      });
    } catch (e) {
      logger.error('Changing the reminder time failed', e);
      setError('The time was not changed. Check the internet connection and try again.');
    }
  };

  // Read on the phone after the first paint (the server's date and time zone differ).
  const [dateLine, setDateLine] = useState('');
  useEffect(() => setDateLine(new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })), []);
  const C = 2 * Math.PI * 22;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <ModuleHeader title="Medicines" subtitle={dateLine ? `மருந்துகள் · ${dateLine}` : 'மருந்துகள்'} />
      <DoneScreen open={!!done} title={done?.title ?? ''} detail={done?.detail} onClose={() => setDone(null)} />

      {itemsLoading ? (
        <LoadingNote label="Loading medicines…" />
      ) : (
        <main className="mx-auto max-w-md space-y-4 px-4 pb-8 pt-2">
          {error && <ErrorNote message={error} onRetry={loadDoses} />}

          {medicines.length === 0 ? (
            <section className="med-card flex flex-col items-center px-6 py-10 text-center">
              <Capsule index={2} size={72} />
              <p className="mt-4 text-xl font-semibold">No medicines yet</p>
              <p className="mt-1 text-base text-muted-foreground">Add each medicine once. The phone then reminds you on time.</p>
              <p className="text-sm text-muted-foreground">ஒரு முறை சேர்த்தால் போதும்</p>
              <Link href="/medicines/add" className="med-pri mt-6 flex h-16 w-full items-center justify-center gap-2 rounded-[1.25rem] text-lg font-semibold">
                <Plus className="h-6 w-6" aria-hidden /> <BiLabel en="Add medicine" ta="சேர்" />
              </Link>
            </section>
          ) : (
            <>
              {/* The one thing to do now. */}
              <section className="med-card p-5">
                {next ? (
                  <>
                    <div className="flex items-center gap-4">
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 text-sm font-semibold text-primary">
                          {(() => {
                            const I = TOD_ICON[next.k];
                            return <I className="h-4 w-4" aria-hidden />;
                          })()}
                          Next · {TOD[next.k].ta}
                        </p>
                        <p className="mt-2 text-[2.5rem] font-bold leading-none tracking-tight tabular-nums">{clockLabel(clocks[next.k])}</p>
                        <p className="mt-1.5 text-base text-muted-foreground">
                          {TOD[next.k].en} · {next.rows.filter((s) => !isTaken(s)).length} to take
                        </p>
                      </div>
                      {total > 0 && (
                        <svg width="68" height="68" viewBox="0 0 56 56" role="img" aria-label={`${takenCount} of ${total} taken today`}>
                          <circle cx="28" cy="28" r="22" fill="none" className="stroke-border" strokeWidth="6" />
                          <circle
                            cx="28" cy="28" r="22" fill="none" className="med-ring-arc stroke-primary" strokeWidth="6" strokeLinecap="round"
                            strokeDasharray={C} strokeDashoffset={C * (1 - takenCount / total)} transform="rotate(-90 28 28)"
                          />
                          <text x="28" y="32" textAnchor="middle" fontSize="13" fontWeight="700" className="fill-foreground">
                            {takenCount}/{total}
                          </text>
                        </svg>
                      )}
                    </div>
                    <div className="mt-4 flex">
                      {next.rows
                        .filter((s) => !isTaken(s))
                        .map((s, i) => (
                          <span key={s.item.id + s.slot} className="rounded-[13px] ring-[3px] ring-card" style={{ marginLeft: i ? -6 : 0 }}>
                            <Capsule index={capsuleIndex(s.item.id)} size={40} />
                          </span>
                        ))}
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => takeAll(next.k)}
                      className="med-pri mt-5 flex h-16 w-full items-center justify-center gap-2 rounded-[1.25rem] text-lg font-semibold transition-transform active:scale-[0.98] disabled:opacity-60"
                    >
                      <Check className="h-6 w-6" aria-hidden /> <BiLabel en="I took them" ta="எடுத்தேன்" />
                    </button>
                  </>
                ) : (
                  <>
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-ok">
                      <Check className="h-4 w-4" aria-hidden /> All done
                    </p>
                    <p className="mt-2 text-[2rem] font-bold leading-tight tracking-tight">
                      {total ? 'Every tablet taken today' : 'Choose when to take them'}
                    </p>
                    <p className="mt-1 text-base text-muted-foreground">{total ? 'இன்று எல்லாம் எடுத்தாச்சு' : 'கீழே நேரம் தேர்வு செய்யுங்கள்'}</p>
                  </>
                )}
              </section>

              {/* The day, by time of day; the bell changes that time's reminder. */}
              {groups.map((g) => {
                const off = muted.includes(clocks[g.k]);
                return (
                  <section key={g.k} className="space-y-2">
                    <div className="flex items-center justify-between gap-2 px-1.5 pt-1">
                      <h2 className="text-xl font-bold tracking-tight">
                        {TOD[g.k].en} <span className="text-sm font-medium text-muted-foreground">{TOD[g.k].ta}</span>
                      </h2>
                      <button
                        type="button"
                        onClick={() => setSheet(g.k)}
                        aria-label={`Change the ${TOD[g.k].en.toLowerCase()} reminder time`}
                        className={`med-card flex h-11 items-center gap-1.5 rounded-full pl-2.5 pr-2 text-base font-semibold active:scale-[0.96] ${off ? 'text-muted-foreground' : 'text-primary'}`}
                      >
                        {off ? <BellOff className="h-[18px] w-[18px]" aria-hidden /> : <Bell className="h-[18px] w-[18px]" aria-hidden />}
                        {off ? `Off · ${clockLabel(clocks[g.k])}` : clockLabel(clocks[g.k])}
                        <ChevronRight className="h-4 w-4" aria-hidden />
                      </button>
                    </div>
                    <ul className="med-card divide-y divide-border overflow-hidden">
                      {g.rows.map((s) => {
                        const t = taken.get(doseId(today, s.item.id, s.slot));
                        const on = t !== undefined;
                        return (
                          <li key={s.item.id + s.slot}>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => toggleOne(s)}
                              aria-pressed={on}
                              className="flex min-h-[4.5rem] w-full items-center gap-3.5 px-4 py-3 text-left"
                            >
                              <Capsule index={capsuleIndex(s.item.id)} />
                              <span className="min-w-0 flex-1">
                                <span className={`block truncate text-[17px] font-semibold ${on ? 'text-muted-foreground' : ''}`}>{s.item.name}</span>
                                <span className="block truncate text-sm text-muted-foreground">
                                  {[tabletWord(doseAmountOf(s.item)), foodText(s.item.withFood)].filter(Boolean).join(' · ')}
                                </span>
                                {on && <span className="block text-[13px] font-semibold text-ok">Taken {t}</span>}
                              </span>
                              <RoundCheck on={on} />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}

              {/* Medicines saved without a time (older entries): ask once. */}
              {noTime.length > 0 && (
                <ul className="med-card divide-y divide-border overflow-hidden">
                  {noTime.map((m) => (
                    <li key={m.id}>
                      <Link href={`/medicines/add?id=${m.id}&step=when`} className="flex min-h-[4.5rem] items-center gap-3.5 px-4 py-3">
                        <Capsule index={capsuleIndex(m.id)} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[17px] font-semibold">{m.name}</span>
                          <span className="block text-sm font-semibold text-primary">Choose when to take it · நேரம் தேர்வு</span>
                        </span>
                        <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}

              {low.length > 0 && (
                <Link href="/medicines/list" className="med-card flex items-center gap-3 px-4 py-3.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-warn ring-4 ring-warn/15" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-semibold">Buy soon · {low.map((m) => m.name.split(' ')[0]).join(', ')}</span>
                    <span className="block text-sm text-muted-foreground">
                      {low[0].name.split(' ')[0]} lasts {daysLeft(low[0])} more day{daysLeft(low[0]) === 1 ? '' : 's'} · வாங்க வேண்டும்
                    </span>
                  </span>
                  <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden />
                </Link>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <Link href="/medicines/list" className="med-card flex h-24 flex-col justify-center gap-1.5 px-4 active:scale-[0.97]">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-tint text-tint-foreground">
                    <List className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="text-base font-semibold leading-tight">My medicines</span>
                  <span className="text-xs text-muted-foreground">என் மருந்துகள்</span>
                </Link>
                <Link href="/medicines/add" className="med-pri flex h-24 flex-col justify-center gap-1.5 rounded-[1.375rem] px-4 active:scale-[0.97]">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20">
                    <Plus className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="text-base font-semibold leading-tight">Add medicine</span>
                  <span className="text-xs opacity-85">மருந்து சேர்</span>
                </Link>
              </div>
            </>
          )}
        </main>
      )}

      <TimeSheet
        tod={sheet}
        clock={sheet ? clocks[sheet] : '08:00'}
        ring={sheet ? !muted.includes(clocks[sheet]) : true}
        onClose={() => setSheet(null)}
        onSave={(c, r) => (sheet ? saveTime(sheet, c, r) : undefined)}
      />
      {bar}
    </div>
  );
}

function MedicinesPageWithLink() {
  return (
    <Suspense fallback={<LoadingNote label="Loading medicines…" />}>
      <MedicinesPage />
    </Suspense>
  );
}

export default MedicinesPageWithLink;
