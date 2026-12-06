'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, Check, ChevronRight, Loader2, Share2 } from 'lucide-react';
import { Bi, StatusBadge } from '@/components/apps/shared';
import {
  clearMilkPaid,
  setMilkDay,
  setMilkPaid,
  type MilkEntry,
  type MilkPayment,
  type MilkSettings,
} from '@/firebase/apps/household';
import { monthLabel, rupees } from '@/lib/dates';
import { litres } from '@/lib/milk';
import { logger } from '@/lib/logger';

type Undo = (message: string, undo: () => void | Promise<void>, ta?: string) => void;

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The month's milk bill, shown first so it is easy to read: total, litres and days, and the price
 * per litre in a box. Typing another price recalculates the total at once (Mark paid and Share use
 * it); "Save for all of <month>" gives every day of that month that price. Other months keep theirs.
 */
export function MilkBill({
  uid,
  month,
  entries,
  settings,
  payment,
  onEntries,
  onPayment,
  onError,
  show,
  calendarLink = false,
}: {
  uid: string;
  month: string;
  entries: MilkEntry[];
  settings: MilkSettings;
  payment: MilkPayment | null;
  onEntries: (entries: MilkEntry[]) => void;
  onPayment: (payment: MilkPayment | null) => void;
  onError: (message: string) => void;
  show: Undo;
  calendarLink?: boolean;
}) {
  const totalLitres = entries.reduce((s, e) => s + e.litres, 0);
  const days = entries.filter((e) => e.litres > 0).length;
  const rates = [...new Set(entries.filter((e) => e.litres > 0).map((e) => e.rate))];
  // The box starts on the price the month was entered at (the latest day's), else today's price.
  const latest = [...entries].sort((a, b) => b.date.localeCompare(a.date)).find((e) => e.litres > 0);
  const savedRate = latest?.rate ?? settings.rate;
  const [rateText, setRateText] = useState(String(savedRate));
  const [saving, setSaving] = useState(false);

  // A new month (or the data loading) resets the box to that month's price.
  useEffect(() => {
    setRateText(String(savedRate));
  }, [month, savedRate]);

  const rate = Number(rateText);
  const validRate = rateText.trim() !== '' && rate > 0;
  const atSaved = round2(entries.reduce((s, e) => s + e.litres * e.rate, 0));
  const total = validRate ? round2(totalLitres * rate) : atSaved;
  const changed = validRate && (rates.length > 1 || rate !== savedRate);
  const name = monthLabel(month).split(' ')[0];

  const applyRate = async () => {
    if (!validRate || saving) return;
    const before = entries;
    setSaving(true);
    try {
      await Promise.all(entries.map((e) => setMilkDay(uid, e.date, e.litres, rate)));
      onEntries(entries.map((e) => ({ ...e, rate })));
      show(`${rupees(rate)} a litre for all of ${name}`, async () => {
        await Promise.all(before.map((e) => setMilkDay(uid, e.date, e.litres, e.rate)));
        onEntries(before);
      }, 'விலை சேமித்தது');
    } catch (err) {
      logger.error('Saving the month price failed', err);
      onError('The new price was not saved. Check the internet connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const togglePaid = async () => {
    try {
      if (payment) {
        const was = payment;
        await clearMilkPaid(uid, month);
        onPayment(null);
        show('Marked not paid', async () => {
          await setMilkPaid(uid, month, was.amount);
          onPayment(was);
        });
      } else {
        await setMilkPaid(uid, month, total);
        onPayment({ id: month, amount: total });
        show(`${rupees(total)} paid`, async () => {
          await clearMilkPaid(uid, month);
          onPayment(null);
        }, 'செலுத்தியது');
      }
    } catch (err) {
      logger.error('Saving milk payment failed', err);
      onError('Payment was not saved. Check the internet connection and try again.');
    }
  };

  const shareBill = () => {
    const text = [`Milk bill · ${monthLabel(month)}`, settings.supplier, `${days} days · ${litres(totalLitres)} × ${rupees(validRate ? rate : savedRate)}`, `Total: ${rupees(total)}`, payment ? 'Paid ✓' : '']
      .filter(Boolean)
      .join('\n');
    const phone = settings.phone?.replace(/\D/g, '');
    const to = phone ? (phone.length === 10 ? `91${phone}` : phone) : '';
    window.open(`https://wa.me/${to}?text=${encodeURIComponent(text)}`, '_blank');
  };

  return (
    <section aria-label={`${name} milk bill`} className="rounded-3xl bg-card p-4 shadow-soft ring-1 ring-border/60">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-base font-medium text-muted-foreground">{name} bill · மாத கணக்கு</p>
          <p className={`text-[2.75rem] font-bold leading-tight tabular-nums ${payment ? 'text-ok' : ''}`}>{rupees(payment ? payment.amount : total)}</p>
          <p className="text-base text-muted-foreground">
            {litres(totalLitres)} · {days} {days === 1 ? 'day' : 'days'}
          </p>
        </div>
        {payment ? <StatusBadge tone="ok" en="Paid" ta="செலுத்தியது" /> : total > 0 && <StatusBadge tone="warn" en="To pay" ta="செலுத்த" />}
      </div>

      <label className="mt-3 flex items-center gap-3 rounded-2xl bg-secondary px-4 py-2">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Price per litre</span>
          <span className="block text-sm text-muted-foreground">லிட்டர் விலை</span>
        </span>
        <span className="text-2xl font-bold text-muted-foreground">₹</span>
        <input
          inputMode="decimal"
          enterKeyHint="done"
          value={rateText}
          onChange={(e) => setRateText(e.target.value.replace(/[^0-9.]/g, '').slice(0, 6))}
          aria-label="Price per litre in rupees"
          className="h-14 w-24 rounded-xl bg-card px-3 text-right text-2xl font-bold tabular-nums outline-none ring-2 ring-primary/40 focus:ring-primary"
        />
      </label>
      {validRate && totalLitres > 0 && (
        <p className="mt-2 px-1 text-base text-muted-foreground tabular-nums">
          {litres(totalLitres)} × {rupees(rate)} = <b className="text-foreground">{rupees(total)}</b>
        </p>
      )}
      {changed && !payment && entries.length > 0 && (
        <button
          type="button"
          onClick={applyRate}
          disabled={saving}
          className="mt-2 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-primary/10 px-3 font-bold text-primary disabled:opacity-60 dark:bg-primary/20"
        >
          {saving ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Check className="h-5 w-5" aria-hidden />}
          Save {rupees(rate)} for all of {name}
        </button>
      )}

      <div className="mt-3 grid grid-cols-2 gap-3">
        <button type="button" onClick={shareBill} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-secondary px-3 font-semibold">
          <Share2 className="h-5 w-5 shrink-0" aria-hidden />
          <Bi en="Share bill" ta="அனுப்பு" />
        </button>
        <button
          type="button"
          onClick={togglePaid}
          disabled={total === 0 && !payment}
          className={`flex min-h-14 items-center justify-center gap-2 rounded-2xl px-3 font-bold disabled:opacity-40 ${
            payment ? 'bg-ok/15 text-ok' : 'bg-primary text-primary-foreground shadow-sm'
          }`}
        >
          <Check className="h-5 w-5 shrink-0" aria-hidden />
          {payment ? <Bi en="Not paid?" ta="மாற்று" /> : <Bi en="Mark paid" ta="செலுத்தியது" />}
        </button>
      </div>

      {calendarLink && (
        <Link href="/milk/month" className="mt-3 flex min-h-14 items-center gap-3 rounded-2xl px-1 font-semibold text-primary">
          <CalendarDays className="h-5 w-5 shrink-0" aria-hidden />
          <Bi en="Full month calendar" ta="மாத நாட்காட்டி" className="flex-1" />
          <ChevronRight className="h-5 w-5 shrink-0" aria-hidden />
        </Link>
      )}
    </section>
  );
}
