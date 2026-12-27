'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Bell, Check, ChevronRight, Clock, Pill, Plus } from 'lucide-react';
import { ModuleHeader } from '@/components/ui/module-header';
import { HeaderButton } from '@/components/ui/page-header';
import { withAuth } from '@/components/Auth/with-auth';
import { EmptyState, ErrorNote, IconBadge, ListGroup, LoadingNote, cardClass, pill } from '@/components/apps/shared';
import { DoneScreen, useUndo } from '@/components/apps/feedback';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import { useInventory } from '@/firebase/firestore/use-inventory';
import { getDosesForDay, markDoseTaken, unmarkDose, doseId } from '@/firebase/apps/household';
import { dayKey, timeLabel } from '@/lib/dates';
import { perDay, slotsFor, type Slot } from '@/lib/medicine-doses';
import { logger } from '@/lib/logger';

// A medicine needs a refill when this many days of pills or fewer are left.
const REFILL_DAYS = 5;
// The next dose is the first not-yet-taken one from this many minutes before its time.
const DUE_EARLY_MIN = 30;

/** "07:30" or "9:00 am" as [hour, minute]. Same rule as src/lib/reminders.ts, so reminder links match. */
function parseTime(t: string): [number, number] | null {
  const m = /^\s*(\d{1,2}):(\d{2})\s*(am|pm)?\s*$/i.exec(t);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  if (m[3]) {
    h = h % 12;
    if (m[3].toLowerCase() === 'pm') h += 12;
  }
  return h > 23 || min > 59 ? null : [h, min];
}
const pad = (n: number) => String(n).padStart(2, '0');
/** The HHMM a reminder link uses for this slot ("0800"), or null for "dose n" slots. */
const hhmmOf = (s: Slot) => {
  const t = s.time ? parseTime(s.time) : null;
  return t ? `${pad(t[0])}${pad(t[1])}` : null;
};
const minutesOf = (s: Slot) => {
  const t = s.time ? parseTime(s.time) : null;
  return t ? t[0] * 60 + t[1] : null;
};
const clock = () => new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
const takenTime = (v: unknown) => {
  const d = (v as { toDate?: () => Date })?.toDate?.();
  return d ? d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '';
};
const slotTime = (s: Slot) => {
  const t = s.time ? parseTime(s.time) : null;
  return t ? timeLabel(`${pad(t[0])}:${pad(t[1])}`) : 'Any time';
};

/** The dose reminder row reads the phone's reminder settings (set in Settings, Reminders). */
function useMedicineReminder() {
  const [on, setOn] = useState(true);
  useEffect(() => {
    try {
      const m = JSON.parse(localStorage.getItem('reminders-v1') ?? '{}')?.medicine;
      setOn(m?.on !== false);
    } catch {
      /* no saved reminder settings: show the default (on) */
    }
  }, []);
  return on;
}

function MedicinesPage() {
  const { user } = useAuthUser();
  const router = useRouter();
  const params = useSearchParams();
  const { items, loading: itemsLoading, updateItem } = useInventory();
  const [today] = useState(dayKey);
  // Dose id → time it was taken ('' when not known).
  const [taken, setTaken] = useState<Map<string, string>>(new Map());
  const [dosesLoading, setDosesLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [view, setView] = useState<'today' | 'all'>('today');
  const [now, setNow] = useState(() => new Date());
  const [done, setDone] = useState<{ title: string; detail?: string } | null>(null);
  const { show, bar } = useUndo();
  const remindersOn = useMedicineReminder();
  const handledLink = useRef(false);

  // Keep "Next dose" current while the screen stays open.
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(t);
  }, []);

  const medicines = useMemo(
    () => items.filter((i) => i.category === 'Medicine').sort((a, b) => a.name.localeCompare(b.name)),
    [items]
  );
  const slots = useMemo(() => medicines.flatMap(slotsFor).sort((a, b) => a.sortKey.localeCompare(b.sortKey)), [medicines]);
  // Undo runs later, so it must read the pill count as it is then, not when the dose was taken.
  const medicinesRef = useRef(medicines);
  medicinesRef.current = medicines;

  const loadDoses = useCallback(async () => {
    if (!user) return;
    setDosesLoading(true);
    setError('');
    try {
      const doses = await getDosesForDay(user.uid, today);
      setTaken(new Map(doses.map((d) => [d.id, takenTime((d as { takenAt?: unknown }).takenAt)])));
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

  const setLocal = (id: string, time: string | null) =>
    setTaken((prev) => {
      const next = new Map(prev);
      if (time === null) next.delete(id);
      else next.set(id, time);
      return next;
    });

  /** Take or undo one dose. Taking counts a pill off the stock; undoing puts it back. Returns true when saved. */
  const setDose = async (s: Slot, take: boolean, offerUndo = true): Promise<boolean> => {
    if (!user) return false;
    const id = doseId(today, s.item.id, s.slot);
    const dose = { itemId: s.item.id, date: today, slot: s.slot };
    const item = medicinesRef.current.find((m) => m.id === s.item.id) ?? s.item;
    setBusy(id);
    setError('');
    setLocal(id, take ? clock() : null);
    try {
      if (take) {
        await markDoseTaken(user.uid, dose);
        await updateItem(item.id, { quantity: Math.max(0, (item.quantity ?? 0) - 1) });
      } else {
        await unmarkDose(user.uid, dose);
        await updateItem(item.id, { quantity: (item.quantity ?? 0) + 1 });
      }
      if (offerUndo) {
        show(`${s.item.name} ${take ? 'taken' : 'not taken'}`, async () => {
          await setDose(s, !take, false);
        });
      }
      return true;
    } catch (e) {
      logger.error('Saving dose failed', e);
      setLocal(id, take ? null : '');
      setError(`${s.item.name} was not saved. Check the internet connection and tap again.`);
      return false;
    } finally {
      setBusy(null);
    }
  };

  const takeNow = async (s: Slot) => {
    if (busy) return;
    if (await setDose(s, true)) setDone({ title: `${s.item.name} taken`, detail: `${slotTime(s)} · ${clock()}` });
  };

  // Deep link /medicines?taken=<medicineId>&slot=<HHMM> (from the reminder): mark that dose taken today
  // (once), show the done screen, then go to /medicines.
  const linkId = params?.get('taken');
  const linkSlot = params?.get('slot');
  useEffect(() => {
    if (handledLink.current || !linkId || !user || itemsLoading || dosesLoading) return;
    handledLink.current = true;
    const s = slots.find((x) => x.item.id === linkId && (hhmmOf(x) === linkSlot || x.slot === linkSlot));
    (async () => {
      if (s) {
        const already = taken.has(doseId(today, s.item.id, s.slot));
        const ok = already || (await setDose(s, true, false));
        if (ok) setDone({ title: `${s.item.name} taken`, detail: already ? 'Already marked today' : `${slotTime(s)} · ${clock()}` });
      }
      router.replace('/medicines');
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkId, linkSlot, user, itemsLoading, dosesLoading, slots, taken]);

  const nowMin = now.getHours() * 60 + now.getMinutes();
  const isTaken = (s: Slot) => taken.has(doseId(today, s.item.id, s.slot));
  const left = slots.filter((s) => !isTaken(s));
  // The earliest dose still to take (a missed earlier one stays on top until it is taken).
  const next = left[0];
  const nextMin = next ? minutesOf(next) : null;
  const nextDue = nextMin !== null && nextMin - DUE_EARLY_MIN <= nowMin;
  const takenCount = slots.length - left.length;

  // Doses grouped by time, in time order.
  const groups = useMemo(() => {
    const out: { key: string; title: string; rows: Slot[] }[] = [];
    for (const s of slots) {
      const key = hhmmOf(s) ?? 'any';
      const g = out.find((x) => x.key === key);
      if (g) g.rows.push(s);
      else out.push({ key, title: slotTime(s), rows: [s] });
    }
    return out;
  }, [slots]);

  const daysLeft = (m: (typeof medicines)[number]) => Math.floor((m.quantity ?? 0) / perDay(m));
  const needsRefill = (m: (typeof medicines)[number]) =>
    daysLeft(m) <= REFILL_DAYS || (m.lowStockThreshold != null && (m.quantity ?? 0) <= m.lowStockThreshold);
  const refillCount = medicines.filter(needsRefill).length;

  const lowMed = medicines.filter(needsRefill).sort((a, b) => daysLeft(a) - daysLeft(b))[0];

  const reminderRow = (
    <li>
      <Link href="/settings/reminders" className="flex min-h-16 items-center gap-3 px-4 py-3 active:bg-background/60">
        <IconBadge icon={Bell} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">Dose reminders · {remindersOn ? 'On' : 'Off'}</span>
          <span className="block text-sm text-muted-foreground">மருந்து நினைவூட்டல்</span>
        </span>
        <span className="text-base font-semibold text-primary">Change</span>
      </Link>
    </li>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <ModuleHeader title="Medicines" subtitle="மருந்துகள்" right={<HeaderButton icon={Plus} label="Add" href="/medicines/add" />} />

      {itemsLoading ? (
        <LoadingNote label="Loading medicines…" />
      ) : medicines.length === 0 ? (
        <main className="mx-auto max-w-md p-4">
          <EmptyState
            icon={Pill}
            title="No medicines yet"
            text="Add each medicine once with how many pills you have and when to take them."
            action={{ label: 'Add medicine', href: '/medicines/add' }}
          />
        </main>
      ) : view === 'all' ? (
        <main className="mx-auto max-w-md space-y-4 p-4 pb-28 text-lg">
          <h2 id="all-meds" className="px-1 text-base font-semibold">
            All medicines · {medicines.length}
          </h2>
          {medicines.map((m) => {
            const d = daysLeft(m);
            return (
              <section key={m.id} aria-label={m.name} className={`${cardClass} p-4`}>
                <div className="flex items-center gap-3">
                  <IconBadge icon={Pill} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-lg font-semibold">{m.name}</span>
                    <span className="block text-sm text-muted-foreground">
                      {perDay(m)} a day{m.reminderTimes?.length ? ` · ${m.reminderTimes.map((t) => slotTimeLabel(t)).join(', ')}` : ''}
                    </span>
                  </span>
                  <span className={`shrink-0 rounded-lg bg-background px-2.5 py-1 text-sm font-semibold tabular-nums ${needsRefill(m) ? 'text-warn' : 'text-ok'}`}>
                    {d} {d === 1 ? 'day' : 'days'} left
                  </span>
                </div>
                <div className="mt-3 flex justify-between text-sm text-muted-foreground">
                  <span className="tabular-nums">{m.quantity ?? 0} pills left</span>
                  {needsRefill(m) && <span className="font-medium text-warn">Refill soon · மருந்து வாங்கவும்</span>}
                </div>
              </section>
            );
          })}
          <ListGroup>
            <li>
              <button type="button" onClick={() => setView('today')} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left active:bg-background/60">
                <span className="min-w-0 flex-1 font-semibold">Back to today&apos;s doses</span>
                <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            </li>
            {reminderRow}
          </ListGroup>
        </main>
      ) : (
        <main className="mx-auto max-w-md space-y-4 p-4 pb-28 text-lg">
          {error && <ErrorNote message={error} onRetry={loadDoses} />}

          <section aria-label="Next dose" className={`${cardClass} p-5`}>
            <p className="text-sm font-medium text-muted-foreground">Today · இன்று</p>
            {dosesLoading ? (
              <p className="mt-2 text-base text-muted-foreground">Loading…</p>
            ) : slots.length > 0 ? (
              <>
                <p className="mt-1 text-[2.5rem] font-semibold leading-tight tracking-tight tabular-nums">
                  {takenCount} <span className="text-lg font-medium text-muted-foreground">of {slots.length} taken</span>
                </p>
                {next ? (
                  <p className={`mt-1 text-base ${nextDue ? 'text-warn' : 'text-muted-foreground'}`}>
                    {nextDue ? 'Due now · இப்போது: ' : 'Next: '}
                    {next.item.name}, {slotTime(next)}
                    {[next.item.dosage ? ` · ${next.item.dosage} a day` : '', next.item.notes ? ` · ${next.item.notes}` : ''].join('')}
                  </p>
                ) : (
                  <p className="mt-1 text-base text-ok">All done today · அனைத்தும் முடிந்தது</p>
                )}
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-background" role="progressbar" aria-valuemin={0} aria-valuemax={slots.length} aria-valuenow={takenCount} aria-label="Doses taken today">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${(takenCount / slots.length) * 100}%` }} />
                </div>
              </>
            ) : (
              <p className="mt-2 text-base text-muted-foreground">No doses set. Add reminder times to a medicine.</p>
            )}
          </section>

          {lowMed && (
            <ListGroup>
              <li>
                <button type="button" onClick={() => setView('all')} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left active:bg-background/60">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-background text-warn">
                    <Pill className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-warn">
                      {lowMed.name}: {daysLeft(lowMed)} {daysLeft(lowMed) === 1 ? 'day' : 'days'} left
                    </span>
                    <span className="block text-sm text-muted-foreground">
                      {refillCount > 1 ? `${refillCount} to refill soon · ` : ''}மருந்து வாங்கவும்
                    </span>
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
                </button>
              </li>
            </ListGroup>
          )}

          {groups.map((g) => {
            const allDone = g.rows.every((s) => isTaken(s));
            const isDue = !allDone && nextDue && next !== undefined && g.rows.includes(next);
            return (
              <section key={g.key} aria-label={g.title} className={`${cardClass} p-4 ${allDone ? 'opacity-70' : ''}`}>
                <div className="flex items-center gap-3">
                  <IconBadge icon={allDone ? Check : Clock} tone={allDone ? 'good' : isDue ? 'tint' : 'muted'} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-lg font-semibold">{g.title}</span>
                  </span>
                  <span className={`shrink-0 rounded-lg bg-background px-2.5 py-1 text-sm font-semibold ${allDone ? 'text-ok' : isDue ? 'text-warn' : 'text-muted-foreground'}`}>
                    {allDone ? 'Taken' : isDue ? 'Due now' : 'Later'}
                  </span>
                </div>
                <div className="mt-3 divide-y divide-border rounded-2xl bg-background">
                  {g.rows.map((s) => {
                    const id = doseId(today, s.item.id, s.slot);
                    const at = taken.get(id);
                    const isDone = taken.has(id);
                    return (
                      <div key={id} className="flex min-h-16 items-center gap-3 px-4 py-3">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{s.item.name}</span>
                          <span className={`block text-sm ${isDone ? 'text-ok' : 'text-muted-foreground'}`}>
                            {isDone ? `Taken${at ? ` · ${at}` : ''}` : s.item.notes || `${s.item.quantity ?? 0} pills left`}
                          </span>
                        </span>
                        {isDone ? (
                          <button type="button" disabled={busy === id} onClick={() => setDose(s, false)} className={`${pill('outline')} shrink-0 px-4 text-muted-foreground`}>
                            Not taken?
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busy === id}
                            onClick={() => takeNow(s)}
                            className={`${pill(isDue && s === next ? 'filled' : 'tonal')} min-w-24 shrink-0 px-4`}
                          >
                            <Check className="h-5 w-5" aria-hidden />
                            Taken
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}

          <ListGroup>
            <li>
              <button type="button" onClick={() => setView('all')} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left active:bg-background/60">
                <IconBadge icon={Pill} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">All medicines · {medicines.length}</span>
                  <span className={`block text-sm ${refillCount ? 'text-warn' : 'text-muted-foreground'}`}>
                    {refillCount ? `${refillCount} to refill soon` : 'Pills and days left · எல்லா மருந்துகள்'}
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            </li>
            {reminderRow}
          </ListGroup>
        </main>
      )}

      <DoneScreen open={done !== null} title={done?.title ?? ''} detail={done?.detail} onClose={() => setDone(null)} />
      {bar}
    </div>
  );
}

/** "9:00 am" from a stored reminder time; falls back to the text as typed. */
function slotTimeLabel(t: string) {
  const p = parseTime(t);
  return p ? timeLabel(`${pad(p[0])}:${pad(p[1])}`) : t;
}

function MedicinesPageWithLink() {
  // useSearchParams needs a Suspense boundary.
  return (
    <Suspense fallback={<LoadingNote label="Loading medicines…" />}>
      <MedicinesPage />
    </Suspense>
  );
}

export default withAuth(MedicinesPageWithLink);
