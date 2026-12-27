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
// Changes whose save hasn't finished: re-applied on top of a refresh, so a slow save is never undone on screen.
const pending = new Map<string, Set<(d: MonthData) => MonthData>>();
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
    p = Promise.all([getMoneyMonth(uid, month), getBills(uid), getBillPayments(uid, month)])
      .then(([entries, bills, payments]) => {
        let data: MonthData = { entries, bills, payments };
        for (const fn of pending.get(k) ?? []) data = fn(data);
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
  put(uid, month, fn(getMonth(uid, month) ?? { entries: [], bills: [], payments: [] }));
  if (!saving) return;
  const k = key(uid, month);
  if (!pending.has(k)) pending.set(k, new Set());
  pending.get(k)!.add(fn);
  const done = () => {
    pending.get(k)?.delete(fn);
  };
  saving.then(done, done);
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
