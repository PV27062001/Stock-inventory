'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Share2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { withAuth } from '@/components/Auth/with-auth';
import { Bi, ErrorNote, LoadingNote, MonthSwitcher, NumberDialog, StatusBadge, useUndo } from '@/components/apps/shared';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import {
  clearMilkDay,
  clearMilkPaid,
  getMilkMonth,
  getMilkPayment,
  getMilkSettings,
  setMilkDay,
  setMilkPaid,
  type MilkEntry,
  type MilkPayment,
  type MilkSettings,
} from '@/firebase/apps/household';
import { dayKey, dayLabel, daysInMonth, monthKey, monthLabel, monthStart, rupees } from '@/lib/dates';
import { litreText, litres } from '@/lib/milk';
import { logger } from '@/lib/logger';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** The whole month: a calendar to fix any day, the bill, Mark paid and Share. */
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
  const totalLitres = entries.reduce((s, e) => s + e.litres, 0);
  const totalAmount = Math.round(entries.reduce((s, e) => s + e.litres * e.rate, 0) * 100) / 100;
  const days = entries.filter((e) => e.litres > 0).length;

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

  const markPaid = async () => {
    if (!user) return;
    setError('');
    try {
      if (payment) {
        const was = payment;
        await clearMilkPaid(user.uid, month);
        setPayment(null);
        show('Marked not paid', async () => {
          await setMilkPaid(user.uid, month, was.amount);
          setPayment(was);
        });
      } else {
        await setMilkPaid(user.uid, month, totalAmount);
        setPayment({ id: month, amount: totalAmount });
        show(`${rupees(totalAmount)} paid`, async () => {
          await clearMilkPaid(user.uid, month);
          setPayment(null);
        }, 'செலுத்தியது');
      }
    } catch (err) {
      logger.error('Saving milk payment failed', err);
      setError('Payment was not saved. Check the internet connection and try again.');
    }
  };

  const shareBill = () => {
    if (!settings) return;
    const text = [`Milk bill · ${monthLabel(month)}`, settings.supplier, `${days} days · ${litres(totalLitres)}`, `Total: ${rupees(totalAmount)}`, payment ? 'Paid ✓' : '']
      .filter(Boolean)
      .join('\n');
    const phone = settings.phone?.replace(/\D/g, '');
    const to = phone ? (phone.length === 10 ? `91${phone}` : phone) : '';
    window.open(`https://wa.me/${to}?text=${encodeURIComponent(text)}`, '_blank');
  };

  const first = monthStart(month);
  const cells: (string | null)[] = [
    ...Array<null>(first.getDay()).fill(null),
    ...Array.from({ length: daysInMonth(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`),
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PageHeader title="Full month" subtitle="Milk · மாத கணக்கு" backHref="/milk" />

      <main className="mx-auto max-w-md space-y-5 p-4 pb-28 text-lg">
        <MonthSwitcher month={month} onChange={setMonth} />
        {error && <ErrorNote message={error} onRetry={load} />}

        {loading ? (
          <LoadingNote />
        ) : (
          <>
            <section className="rounded-3xl bg-card p-4 shadow-soft ring-1 ring-border/60">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-base text-muted-foreground">
                    {days} days · {litres(totalLitres)}
                  </p>
                  <p className={`text-[2.75rem] font-bold leading-tight tabular-nums ${payment ? 'text-ok' : ''}`}>{rupees(totalAmount)}</p>
                </div>
                {payment ? <StatusBadge tone="ok" en="Paid" ta="செலுத்தியது" /> : totalAmount > 0 && <StatusBadge tone="warn" en="To pay" ta="செலுத்த" />}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <button type="button" onClick={shareBill} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-secondary px-3 font-semibold">
                  <Share2 className="h-5 w-5 shrink-0" aria-hidden />
                  <Bi en="Share bill" ta="அனுப்பு" />
                </button>
                <button
                  type="button"
                  onClick={markPaid}
                  disabled={totalAmount === 0 && !payment}
                  className={`flex min-h-14 items-center justify-center gap-2 rounded-2xl px-3 font-bold disabled:opacity-40 ${
                    payment ? 'bg-ok/15 text-ok' : 'bg-primary text-primary-foreground shadow-sm'
                  }`}
                >
                  <Check className="h-5 w-5 shrink-0" aria-hidden />
                  {payment ? <Bi en="Not paid?" ta="மாற்று" /> : <Bi en="Mark paid" ta="செலுத்தியது" />}
                </button>
              </div>
            </section>

            <section className="rounded-3xl bg-card p-2 shadow-soft ring-1 ring-border/60" aria-label="Calendar">
              <div className="grid grid-cols-7 text-center text-sm font-semibold text-muted-foreground">
                {WEEKDAYS.map((d, i) => (
                  <span key={i} className="py-1">
                    {d}
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {cells.map((date, i) => {
                  if (!date) return <span key={`b${i}`} />;
                  const e = byDay.get(date);
                  const future = date > today;
                  return (
                    <button
                      key={date}
                      type="button"
                      disabled={future}
                      onClick={() => setEditing(date)}
                      aria-label={`${dayLabel(date)}: ${e ? (e.litres > 0 ? litres(e.litres) : 'no milk') : 'not entered'}`}
                      className="flex h-16 flex-col items-center justify-center disabled:opacity-30"
                    >
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-full text-lg font-semibold ${
                          date === today ? 'text-primary ring-2 ring-primary' : e && e.litres > 0 ? 'bg-primary/15 dark:bg-primary/25' : ''
                        }`}
                      >
                        {Number(date.slice(8))}
                      </span>
                      <span className="h-5 text-sm font-semibold leading-5 text-muted-foreground">{e ? (e.litres > 0 ? litreText(e.litres) : '–') : ''}</span>
                    </button>
                  );
                })}
              </div>
            </section>
            <p className="px-1 text-base text-muted-foreground">Tap a day to enter or change its milk.</p>
          </>
        )}
      </main>

      <NumberDialog
        open={editing !== null}
        title={editing ? `Litres on ${dayLabel(editing)}` : ''}
        description="Type 0 for no milk."
        initial={editing ? byDay.get(editing)?.litres : undefined}
        unit="L"
        quick={[0.5, 1, 1.5, 2]}
        allowZero
        onSave={(v) => (editing ? saveDay(editing, v) : undefined)}
        onClose={() => setEditing(null)}
      />
      {bar}
    </div>
  );
}

export default withAuth(MilkMonthPage);
