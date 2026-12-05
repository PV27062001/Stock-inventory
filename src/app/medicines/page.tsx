'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Check, ChevronDown, ChevronRight, ClipboardList, Pill, Plus } from 'lucide-react';
import { ModuleHeader } from '@/components/ui/module-header';
import { HeaderButton } from '@/components/ui/page-header';
import { withAuth } from '@/components/Auth/with-auth';
import { Bi, EmptyState, ErrorNote, IconBadge, ListGroup, LoadingNote, StatusBadge, useUndo } from '@/components/apps/shared';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import { useInventory } from '@/firebase/firestore/use-inventory';
import { getDosesForDay, markDoseTaken, unmarkDose, doseId } from '@/firebase/apps/household';
import { dayKey, dayLabel, timeLabel } from '@/lib/dates';
import { partOfDay } from '@/lib/household-labels';
import { logger } from '@/lib/logger';
import type { InventoryItem } from '@/types';

// A medicine needs a refill when this many days of pills or fewer are left.
const REFILL_DAYS = 5;
// A dose counts as "due now" from this many minutes before its time.
const DUE_EARLY_MIN = 30;

type Slot = { item: InventoryItem; slot: string; time?: string; sortKey: string };
type DoseState = 'taken' | 'due' | 'later';

/** Today's doses for one medicine: its reminder times, else "Dose 1…n" from pills per day. */
const slotsFor = (item: InventoryItem): Slot[] => {
  if (item.reminderTimes?.length) {
    return item.reminderTimes.map((t) => ({ item, slot: t, time: t, sortKey: t }));
  }
  const n = Math.max(1, Number(item.dosage) || 1);
  return Array.from({ length: n }, (_, i) => ({ item, slot: `dose-${i + 1}`, sortKey: `99:${i}` }));
};

const perDay = (item: InventoryItem) => Math.max(1, item.reminderTimes?.length || Number(item.dosage) || 1);
const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
};
const takenTime = (v: unknown) => {
  const d = (v as { toDate?: () => Date })?.toDate?.();
  return d ? d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '';
};

function MedicinesPage() {
  const { user } = useAuthUser();
  const { items, loading: itemsLoading, updateItem } = useInventory();
  const [today] = useState(dayKey);
  // Dose id → time it was taken ('' when not known).
  const [taken, setTaken] = useState<Map<string, string>>(new Map());
  const [dosesLoading, setDosesLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const { show, bar } = useUndo();

  // Keep "Due now" current while the screen stays open.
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

  /** Take or undo one dose. Taking counts a pill off the stock; undoing puts it back. */
  const setDose = async (s: Slot, take: boolean, offerUndo = true) => {
    if (!user || busy) return;
    const id = doseId(today, s.item.id, s.slot);
    const dose = { itemId: s.item.id, date: today, slot: s.slot };
    const item = medicinesRef.current.find((m) => m.id === s.item.id) ?? s.item;
    setBusy(id);
    setError('');
    setLocal(id, take ? new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : null);
    try {
      if (take) {
        await markDoseTaken(user.uid, dose);
        await updateItem(item.id, { quantity: Math.max(0, (item.quantity ?? 0) - 1) });
      } else {
        await unmarkDose(user.uid, dose);
        await updateItem(item.id, { quantity: (item.quantity ?? 0) + 1 });
      }
      if (offerUndo) {
        show(`${s.item.name} ${take ? 'taken' : 'not taken'}`, () => setDose(s, !take, false), take ? 'எடுத்தது' : 'எடுக்கவில்லை');
      }
    } catch (e) {
      logger.error('Saving dose failed', e);
      setLocal(id, take ? null : '');
      setError(`${s.item.name} was not saved. Check the internet connection and tap again.`);
    } finally {
      setBusy(null);
    }
  };

  const nowMin = now.getHours() * 60 + now.getMinutes();
  const stateOf = (s: Slot): DoseState => {
    if (taken.has(doseId(today, s.item.id, s.slot))) return 'taken';
    if (!s.time) return 'due';
    return minutes(s.time) - DUE_EARLY_MIN <= nowMin ? 'due' : 'later';
  };
  const takenCount = slots.filter((s) => stateOf(s) === 'taken').length;
  const refills = medicines.filter((m) => {
    const days = Math.floor((m.quantity ?? 0) / perDay(m));
    return days <= REFILL_DAYS || (m.lowStockThreshold != null && (m.quantity ?? 0) <= m.lowStockThreshold);
  });
  const allDone = !dosesLoading && slots.length > 0 && takenCount === slots.length;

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
      ) : (
        <main className="mx-auto max-w-md space-y-3 p-4 pb-28 text-lg">
          {error && <ErrorNote message={error} onRetry={loadDoses} />}

          <div className="flex items-end justify-between gap-3 px-1">
            <p className="text-base font-medium text-muted-foreground">
              Today · {dayLabel(today)}
              <span className="block text-sm">இன்று</span>
            </p>
            <p className="text-right">
              <span className="text-[2rem] font-bold tabular-nums">{dosesLoading ? '…' : `${takenCount}/${slots.length}`}</span>{' '}
              <span className="text-base font-semibold text-muted-foreground">{allDone ? 'all taken' : 'taken'}</span>
            </p>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-secondary" role="progressbar" aria-valuemin={0} aria-valuemax={slots.length} aria-valuenow={takenCount} aria-label="Doses taken today">
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${slots.length ? (takenCount / slots.length) * 100 : 0}%` }} />
          </div>

          {refills.length > 0 && (
            <div className="flex items-center gap-3 rounded-3xl bg-warn/15 p-4 ring-1 ring-warn/40">
              <AlertTriangle className="h-6 w-6 shrink-0 text-warn" aria-hidden />
              <p className="text-base">
                <b>{refills.length === 1 ? refills[0].name : `${refills.length} medicines`}</b> {refills.length === 1 ? 'is' : 'are'} running out. Buy more soon.
                <span className="block text-sm text-muted-foreground">மருந்து தீர்ந்து வருகிறது</span>
              </p>
            </div>
          )}

          {allDone && (
            <div className="flex items-center gap-3 rounded-3xl bg-ok/15 p-4 text-ok ring-1 ring-ok/30">
              <Check className="h-6 w-6 shrink-0" aria-hidden />
              <Bi en="All doses taken today" ta="இன்றைய மருந்துகள் முடிந்தது" className="font-semibold" />
            </div>
          )}

          {slots.map((s) => {
            const id = doseId(today, s.item.id, s.slot);
            const st = dosesLoading ? 'later' : stateOf(s);
            const part = s.time ? partOfDay(s.time) : null;
            const PartIcon = part?.icon;
            return (
              <article key={id} className={`rounded-3xl bg-card p-4 shadow-soft ${st === 'due' ? 'ring-2 ring-primary' : 'ring-1 ring-border/60'}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-base text-muted-foreground">
                      {PartIcon && <PartIcon className="h-4 w-4 shrink-0" aria-hidden />}
                      {part && s.time ? `${part.en} ${timeLabel(s.time)} · ${part.ta}` : `Dose ${s.slot.replace('dose-', '')} · any time`}
                    </p>
                    <p className={`mt-0.5 text-[1.375rem] font-bold leading-snug ${st === 'taken' ? 'text-muted-foreground' : ''}`}>{s.item.name}</p>
                  </div>
                  {st === 'taken' ? (
                    <StatusBadge tone="ok" en="Taken" ta="எடுத்தது" />
                  ) : st === 'due' ? (
                    <StatusBadge tone="warn" en="Due now" ta="இப்போது" />
                  ) : (
                    <StatusBadge tone="muted" en="Later" ta="பிறகு" />
                  )}
                </div>

                {st === 'due' && (
                  <button
                    type="button"
                    disabled={busy === id}
                    onClick={() => setDose(s, true)}
                    className="mt-3 flex h-16 w-full items-center justify-center gap-3 rounded-2xl bg-primary text-xl font-bold text-primary-foreground shadow-sm active:scale-[0.99] disabled:opacity-60"
                  >
                    <Pill className="h-6 w-6" aria-hidden />
                    <Bi en="Take" ta="எடு" className="items-start" />
                  </button>
                )}
                {st === 'later' && !dosesLoading && (
                  <button type="button" disabled={busy === id} onClick={() => setDose(s, true)} className="mt-3 min-h-14 w-full rounded-2xl bg-secondary font-semibold">
                    Take now · இப்போதே எடு
                  </button>
                )}
                {st === 'taken' && (
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <p className="font-semibold text-ok">✓ Taken{taken.get(id) ? ` at ${taken.get(id)}` : ''}</p>
                    <button type="button" disabled={busy === id} onClick={() => setDose(s, false)} className="min-h-12 rounded-xl px-3 text-base font-semibold text-muted-foreground">
                      Not taken?
                    </button>
                  </div>
                )}
              </article>
            );
          })}

          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            aria-expanded={showAll}
            className="flex min-h-16 w-full items-center justify-center gap-3 rounded-2xl bg-secondary px-4 font-semibold"
          >
            <ClipboardList className="h-6 w-6 shrink-0" aria-hidden />
            <Bi en="All medicines & refills" ta="அனைத்து மருந்துகள்" className="flex-1 items-start" />
            <ChevronDown className={`h-6 w-6 shrink-0 transition-transform ${showAll ? 'rotate-180' : ''}`} aria-hidden />
          </button>

          {showAll && (
            <ListGroup>
              {medicines.map((m) => {
                const left = m.quantity ?? 0;
                const days = Math.floor(left / perDay(m));
                const low = refills.includes(m);
                return (
                  <li key={m.id}>
                    <Link href={`/medicines/add?id=${m.id}`} className="flex min-h-[4.5rem] items-center gap-3 px-4 py-3 active:bg-secondary">
                      <IconBadge icon={Pill} tone={low ? 'bad' : 'primary'} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{m.name}</span>
                        <span className="block text-base text-muted-foreground">
                          {left} pills · {perDay(m)} a day
                        </span>
                      </span>
                      <span className={`shrink-0 rounded-full px-3 py-1 text-base font-bold ${low ? 'bg-warn/15 text-warn' : 'bg-ok/15 text-ok'}`}>
                        {low ? (days <= 0 ? 'Refill now' : `${days} days`) : `${days} days`}
                      </span>
                      <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ListGroup>
          )}
        </main>
      )}
      {bar}
    </div>
  );
}

export default withAuth(MedicinesPage);
