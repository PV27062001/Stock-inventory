'use client';

import { useEffect, useState } from 'react';
import {
  watchDosesForDay,
  watchMilkMonth,
  watchMilkSettings,
  type DoseDoc,
  type MilkEntry,
  type MilkSettings,
} from '@/firebase/apps/household';

/**
 * Live today's doses from Firestore's own cache (read-your-writes): a tap shows at once, offline too,
 * and a change on another phone flows in. One subscription replaces the old on-demand read plus the
 * hand-kept note. `loading` is true only until the first callback (instant when the day is cached).
 */
export function useDosesForDay(uid: string | undefined, date: string) {
  const [doses, setDoses] = useState<DoseDoc[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!uid) {
      setDoses([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    return watchDosesForDay(uid, date, (d) => {
      setDoses(d);
      setLoading(false);
    });
  }, [uid, date]);
  return { doses, loading };
}

/** Live milk entries for a month. */
export function useMilkMonth(uid: string | undefined, month: string): MilkEntry[] {
  const [entries, setEntries] = useState<MilkEntry[]>([]);
  useEffect(() => {
    if (!uid) {
      setEntries([]);
      return;
    }
    return watchMilkMonth(uid, month, setEntries);
  }, [uid, month]);
  return entries;
}

/** Live milk settings. */
export function useMilkSettings(uid: string | undefined): MilkSettings | null {
  const [settings, setSettings] = useState<MilkSettings | null>(null);
  useEffect(() => {
    if (!uid) {
      setSettings(null);
      return;
    }
    return watchMilkSettings(uid, setSettings);
  }, [uid]);
  return settings;
}
