'use client';

import { useEffect, useState } from 'react';
import { Check, Loader2, Share2 } from 'lucide-react';
import { DoneScreen } from '@/components/apps/feedback';
import { cardClass, chip, pill } from '@/components/apps/shared';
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

type Undo = (message: string, undo?: () => void | Promise<void>) => void;

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The month's milk bill calculator: total, litres x price breakdown, and the price per litre in a
 * box. Typing another price recalculates the total at once (Mark paid and Share use it); "Save for
 * all of <month>" gives every day of that month that price. Mark paid ends on the done tick screen.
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
}) {
  const totalLitres = entries.reduce((s, e) => s + e.litres, 0);
  const days = entries.filter((e) => e.litres > 0).length;
  const rates = [...new Set(entries.filter((e) => e.litres > 0).map((e) => e.rate))];
  // The box starts on the price the month was entered at (the latest day's), else today's price.
  const latest = [...entries].sort((a, b) => b.date.localeCompare(a.date)).find((e) => e.litres > 0);
  const savedRate = latest?.rate ?? settings.rate;
  const [rateText, setRateText] = useState(String(savedRate));
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<string | null>(null);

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
      });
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
        setDone(`${rupees(total)} paid`);
      }
    } catch (err) {
      logger.error('Saving milk payment failed', err);
      onError('Payment was not saved. Check the internet connection and try again.');
    }
  };

  const shareBill = () => {
    const text = [
      `Milk bill · ${monthLabel(month)}`,
      settings.supplier,
      `${days} days · ${litres(totalLitres)} × ${rupees(validRate ? rate : savedRate)}`,
      `Total: ${rupees(total)}`,
      payment ? 'Paid' : '',
    ]
      .filter(Boolean)
      .join('\n');
    const phone = settings.phone?.replace(/\D/g, '');
    const to = phone ? (phone.length === 10 ? `91${phone}` : phone) : '';
    window.open(`https://wa.me/${to}?text=${encodeURIComponent(text)}`, '_blank');
  };

  const stepRate = (delta: number) => setRateText(String(Math.max(1, round2((validRate ? rate : savedRate) + delta))));
  const round = 'flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-tint text-2xl font-semibold text-tint-foreground active:scale-95 disabled:opacity-50';
  const quick = [...new Set([50, 55, 60, 65, savedRate])].sort((a, b) => a - b).slice(0, 5);

  return (
    <section aria-label={`${name} milk bill`} className="space-y-4">
      <div className={`${cardClass} p-5`}>
        <p className="flex items-center justify-between gap-2 text-sm font-medium text-muted-foreground">
          <span>{name} · மாத கணக்கு</span>
          <span className={`rounded-lg bg-background px-2.5 py-1 font-semibold ${payment ? 'text-ok' : total > 0 ? 'text-warn' : 'text-muted-foreground'}`}>
            {payment ? 'Paid' : total > 0 ? 'To pay' : 'No milk yet'}
          </span>
        </p>
        <p className="mt-1 text-[2.5rem] font-semibold leading-tight tracking-tight tabular-nums">{rupees(payment ? payment.amount : total)}</p>
        <p className="text-sm text-muted-foreground">
          {litres(totalLitres)} · {days} {days === 1 ? 'day' : 'days'}
          {validRate && totalLitres > 0 ? ` · ${litres(totalLitres)} × ${rupees(rate)}` : ''}
        </p>
      </div>

      <div className={`${cardClass} p-5`}>
        <p className="text-sm font-medium text-muted-foreground">Price per litre · லிட்டர் விலை</p>
        <div className="mt-3 flex items-center gap-3">
          <button type="button" onClick={() => stepRate(-1)} aria-label="Decrease price" className={round}>
            −
          </button>
          <label className="flex min-w-0 flex-1 items-center justify-center gap-1">
            <span className="text-[2rem] font-semibold text-muted-foreground">₹</span>
            <input
              inputMode="decimal"
              enterKeyHint="done"
              value={rateText}
              onChange={(e) => setRateText(e.target.value.replace(/[^0-9.]/g, '').slice(0, 6))}
              aria-label="Price per litre in rupees"
              className="h-14 w-28 rounded-2xl bg-transparent text-center text-[2rem] font-semibold tabular-nums text-foreground outline-none focus:bg-background"
            />
          </label>
          <button type="button" onClick={() => stepRate(1)} aria-label="Increase price" className={round}>
            +
          </button>
        </div>
        <div className="mt-3 flex flex-wrap justify-between gap-2">
          {quick.map((r) => (
            <button key={r} type="button" onClick={() => setRateText(String(r))} className={`${chip(validRate && rate === r)} rounded-full border-transparent ${validRate && rate === r ? '' : 'bg-background'}`}>
              {rupees(r)}
            </button>
          ))}
        </div>
        {changed && !payment && entries.length > 0 && (
          <button type="button" onClick={applyRate} disabled={saving} className={`${pill('tonal')} mt-3 w-full`}>
            {saving ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Check className="h-5 w-5" aria-hidden />}
            Save {rupees(rate)} for all of {name}
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={shareBill} className={pill('tonal', 'lg')}>
          <Share2 className="h-5 w-5 shrink-0" aria-hidden />
          Share
        </button>
        <button type="button" onClick={togglePaid} disabled={total === 0 && !payment} className={pill(payment ? 'outline' : 'filled', 'lg')}>
          <Check className="h-5 w-5 shrink-0" aria-hidden />
          {payment ? 'Not paid?' : 'Mark paid'}
        </button>
      </div>

      <DoneScreen open={done !== null} title={done ?? ''} detail={`${name} milk bill`} onClose={() => setDone(null)} />
    </section>
  );
}
