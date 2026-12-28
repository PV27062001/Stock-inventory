'use client';

import { useCallback, useEffect, useReducer, useState } from 'react';
import { getBillPayments, getBills, getMoneyMonth, type Bill, type BillPayment, type MoneyEntry } from '@/firebase/apps/household';
import { shiftMonth } from '@/lib/dates';
import { logger } from '@/lib/logger';

/**
 * Money data kept between screens and app starts (spec 11 "Fast"): a month's entries, the bills
 * and that month's bill payments. Screens show what is kept at once and refresh quietly in the
 * background, so opening Money, Bills or another month never shows a loading screen once it has
 * loaded before. Changes are applied here first (instantly), then saved.
 */
export type MonthData = { entries: MoneyEntry[]; bills: Bill[]; payments: BillPayment[] };

const DISK = 'money-cache-v1';
const KEEP = 8; // months kept on the phone
const mem = new Map<string, MonthData>();
const listeners = new Set<() => void>();
const inflight = new Map<string, Promise<void>>();
// Changes not yet in every server read: re-applied on top of a refresh, so a slow save is never undone
// on screen. `settled` is when the save finished; a read that started after that already has it.
type Change = { fn: (d: MonthData) => MonthData; settled?: number };
const pending = new Map<string, Set<Change>>();
// Bumped on sign-out, so a read still on its way for the old account is dropped.
let generation = 0;
let diskRead = false;
const key = (uid: string, month: string) => `${uid}:${month}`;

function readDisk() {
  if (diskRead || typeof window === 'undefined') return;
  diskRead = true;
  try {
    const saved = JSON.parse(localStorage.getItem(DISK) || '{}') as Record<string, MonthData>;
    for (const [k, v] of Object.entries(saved)) if (!mem.has(k) && v?.entries) mem.set(k, v);
  } catch {
    /* nothing kept, or storage unavailable */
  }
}

function writeDisk() {
  try {
    localStorage.setItem(DISK, JSON.stringify(Object.fromEntries([...mem.entries()].slice(-KEEP))));
  } catch {
    /* storage full or unavailable: this visit only */
  }
}

export const getMonth = (uid: string, month: string): MonthData | undefined => {
  readDisk();
  return mem.get(key(uid, month));
};

const put = (uid: string, month: string, data: MonthData) => {
  const k = key(uid, month);
  mem.delete(k); // re-insert so it counts as the most recent
  mem.set(k, data);
  writeDisk();
  listeners.forEach((l) => l());
};

/** Reads a month from the server into the store (one read at a time per month). */
export function loadMonth(uid: string, month: string): Promise<void> {
  const k = key(uid, month);
  let p = inflight.get(k);
  if (!p) {
    const started = Date.now();
    const gen = generation;
    p = Promise.all([getMoneyMonth(uid, month), getBills(uid), getBillPayments(uid, month)])
      .then(([entries, bills, payments]) => {
        if (gen !== generation) return;
        let data: MonthData = { entries, bills, payments };
        for (const c of [...(pending.get(k) ?? [])]) {
          if (c.settled !== undefined && c.settled < started) pending.get(k)!.delete(c); // this read has it
          else data = c.fn(data);
        }
        put(uid, month, data);
      })
      .finally(() => inflight.delete(k));
    inflight.set(k, p);
  }
  return p;
}

/**
 * Changes a month in the store at once (the screen updates instantly). Pass the save's promise as
 * `saving` and the change is kept on top of any refresh until the save finishes. `fn` must be safe to
 * apply twice (add only if missing, remove by id, set by id).
 */
export function changeMonth(uid: string, month: string, fn: (d: MonthData) => MonthData, saving?: Promise<unknown>) {
  // A month never opened is not made up from this one change (it would show no bills and wrong
  // totals): the change waits and is applied when the month is read.
  const now = getMonth(uid, month);
  if (now) put(uid, month, fn(now));
  if (!saving) return;
  const k = key(uid, month);
  if (!pending.has(k)) pending.set(k, new Set());
  const c: Change = { fn };
  pending.get(k)!.add(c);
  saving.then(
    () => {
      c.settled = Date.now();
    },
    () => {
      pending.get(k)?.delete(c);
    },
  );
}

/** Re-reads every month kept for this account (after a bill is added, changed or deleted). */
export function refreshMonths(uid: string) {
  readDisk();
  for (const k of mem.keys()) if (k.startsWith(`${uid}:`)) loadMonth(uid, k.slice(uid.length + 1)).catch(() => {});
}

/** Forgets every kept month (sign-out). */
export function clearMoneyStore() {
  generation++;
  mem.clear();
  pending.clear();
  inflight.clear();
}

/** Changes that are safe to apply twice. */
export const withEntry = (entry: MoneyEntry) => (d: MonthData): MonthData =>
  d.entries.some((e) => e.id === entry.id) ? d : { ...d, entries: [entry, ...d.entries].sort((a, b) => b.date.localeCompare(a.date)) };
export const withoutEntry = (id: string) => (d: MonthData): MonthData => ({ ...d, entries: d.entries.filter((e) => e.id !== id) });
export const withAmount = (id: string, amount: number) => (d: MonthData): MonthData => ({
  ...d,
  entries: d.entries.map((e) => (e.id === id ? { ...e, amount } : e)),
});
export const withPayment = (billId: string, payment: BillPayment | null) => (d: MonthData): MonthData => ({
  ...d,
  payments: [...d.payments.filter((p) => p.billId !== billId), ...(payment ? [payment] : [])],
});

/** A month's money data for a screen: kept data at once, then the fresh copy. Also fetches the month before. */
export function useMoneyMonth(uid: string | undefined, month: string) {
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const [error, setError] = useState('');

  useEffect(() => {
    listeners.add(rerender);
    return () => {
      listeners.delete(rerender);
    };
  }, []);

  const refresh = useCallback(async () => {
    if (!uid) return;
    setError('');
    try {
      await loadMonth(uid, month);
    } catch (e) {
      logger.error('Loading money failed', e);
      setError('This month could not be loaded. Check the internet connection.');
    }
  }, [uid, month]);

  useEffect(() => {
    refresh();
    // Ready before the person taps the previous-month arrow.
    if (uid && !getMonth(uid, shiftMonth(month, -1))) loadMonth(uid, shiftMonth(month, -1)).catch(() => {});
  }, [refresh, uid, month]);

  const data = uid ? getMonth(uid, month) : undefined;
  return {
    entries: data?.entries ?? [],
    bills: data?.bills ?? [],
    payments: data?.payments ?? [],
    /** Only true the very first time a month is opened on this phone. */
    loading: !data && !error,
    error,
    refresh,
  };
}
