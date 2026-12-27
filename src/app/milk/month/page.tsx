'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/page-header';
import { withAuth } from '@/components/Auth/with-auth';
import { ErrorNote, LoadingNote, MonthSwitcher, NumberDialog } from '@/components/apps/shared';
import { useUndo } from '@/components/apps/feedback';
import { MilkBill } from '@/components/apps/milk-bill';
import { MilkCalendar } from '@/components/apps/milk-calendar';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import {
  clearMilkDay,
  getMilkMonth,
  getMilkPayment,
  getMilkSettings,
  setMilkDay,
  type MilkEntry,
  type MilkPayment,
  type MilkSettings,
} from '@/firebase/apps/household';
import { dayKey, dayLabel, monthKey } from '@/lib/dates';
import { litres } from '@/lib/milk';
import { logger } from '@/lib/logger';

/** The bill calculator and the whole month: change the price, see the total, Mark paid, fix any day. */
function MilkMonthPage() {
  const { user } = useAuthUser();
  const today = dayKey();
  const [month, setMonth] = useState(monthKey);
  const [settings, setSettings] = useState<MilkSettings | null>(null);
  const [entries, setEntries] = useState<MilkEntry[]>([]);
  const [payment, setPayment] = useState<MilkPayment | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const { show, bar } = useUndo();

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError('');
    try {
      const [s, e, p] = await Promise.all([getMilkSettings(user.uid), getMilkMonth(user.uid, month), getMilkPayment(user.uid, month)]);
      setSettings(s);
      setEntries(e);
      setPayment(p);
    } catch (err) {
      logger.error('Loading milk month failed', err);
      setError('This month could not be loaded. Check the internet connection.');
    } finally {
      setLoading(false);
    }
  }, [user, month]);

  useEffect(() => {
    load();
  }, [load]);

  const byDay = useMemo(() => new Map(entries.map((e) => [e.date, e])), [entries]);

  const putLocal = (date: string, value?: MilkEntry) => setEntries((prev) => [...prev.filter((e) => e.date !== date), ...(value ? [value] : [])]);

  const saveDay = async (date: string, l: number) => {
    if (!user || !settings) return;
    const before = byDay.get(date);
    setError('');
    try {
      const rate = before?.rate ?? settings.rate;
      await setMilkDay(user.uid, date, l, rate);
      putLocal(date, { id: date, date, month, litres: l, rate });
      setEditing(null);
      show(`${dayLabel(date)}: ${l > 0 ? litres(l) : 'no milk'}`, async () => {
        if (before) await setMilkDay(user.uid, date, before.litres, before.rate);
        else await clearMilkDay(user.uid, date);
        putLocal(date, before);
      });
    } catch (err) {
      logger.error('Saving milk failed', err);
      setError(`${dayLabel(date)} was not saved. Check the internet connection and try again.`);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PageHeader title="Milk bill" subtitle="பால் பில் · மாத கணக்கு" backHref="/milk" />

      <main className="mx-auto max-w-md space-y-4 p-4 pb-28 text-lg">
        <MonthSwitcher month={month} onChange={setMonth} />
        {error && <ErrorNote message={error} onRetry={load} />}

        {loading ? (
          <LoadingNote />
        ) : (
          <>
            {user && settings && (
              <MilkBill
                uid={user.uid}
                month={month}
                entries={entries}
                settings={settings}
                payment={payment}
                onEntries={setEntries}
                onPayment={setPayment}
                onError={setError}
                show={show}
              />
            )}

            <MilkCalendar month={month} byDay={byDay} today={today} onPick={setEditing} />
            <p className="px-1 text-sm text-muted-foreground">Tap a day to enter or change its milk.</p>
          </>
        )}
      </main>

      <NumberDialog
        open={editing !== null}
        title={editing ? `Litres on ${dayLabel(editing)}` : ''}
        description="Type 0 for no milk."
        initial={editing ? byDay.get(editing)?.litres || undefined : undefined}
        unit="L"
        quick={[0.5, 0.75, 1, 1.5]}
        allowZero
        onSave={(v) => (editing ? saveDay(editing, v) : undefined)}
        onClose={() => setEditing(null)}
      />
      {bar}
    </div>
  );
}

export default withAuth(MilkMonthPage);
