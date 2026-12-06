'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, Loader2, NotebookPen } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { withAuth } from '@/components/Auth/with-auth';
import { BrandLoader } from '@/components/app/brand-loader';
import { Bi, ErrorNote, Keypad, chip, fieldClass } from '@/components/apps/shared';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import { addMoneyEntry, type MoneyType } from '@/firebase/apps/household';
import { dayKey, dayLabel, monthKey, rupees } from '@/lib/dates';
import { MONEY_CATEGORIES } from '@/lib/household-labels';
import { MONEY_ADDED_KEY } from '@/lib/money';
import { logger } from '@/lib/logger';

const QUICK: Record<MoneyType, number[]> = {
  expense: [50, 100, 200, 500],
  income: [500, 1000, 5000, 10000],
};

const yesterday = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return dayKey(d);
};

/** Two steps: the amount on the keypad, then one tap on what it was for, which saves. */
function AddMoneyContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { user } = useAuthUser();
  const [type, setType] = useState<MoneyType>(params?.get('type') === 'income' ? 'income' : 'expense');
  const [step, setStep] = useState<1 | 2>(1);
  const [amount, setAmount] = useState('');
  // Adding from a past month (via the month switcher) starts on that month's last day.
  const [date, setDate] = useState(() => {
    // From a day in the Money calendar: that day.
    const d = params?.get('date');
    if (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= dayKey()) return d;
    const m = params?.get('month');
    if (m && /^\d{4}-\d{2}$/.test(m) && m < monthKey()) {
      const [y, mo] = m.split('-').map(Number);
      return dayKey(new Date(y, mo, 0));
    }
    return dayKey();
  });
  const [note, setNote] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState('');

  const value = Math.round(Number(amount) * 100) / 100;
  const isIncome = type === 'income';

  const save = async (category: string) => {
    if (!user || saving || !(value > 0) || !date || date > dayKey()) return;
    setSaving(category);
    setError('');
    try {
      const id = await addMoneyEntry(user.uid, { type, amount: value, category, date, ...(note.trim() ? { note: note.trim() } : {}) });
      try {
        sessionStorage.setItem(MONEY_ADDED_KEY, JSON.stringify({ id, amount: value, category, type }));
      } catch {
        /* storage unavailable: saved, just without the Undo bar */
      }
      router.push('/money');
    } catch (err) {
      logger.error('Saving money entry failed', err);
      setError('Not saved. Check the internet connection and tap again.');
      setSaving(null);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PageHeader title={isIncome ? 'Money came in' : 'Money spent'} subtitle={isIncome ? 'Money · வரவு' : 'Money · செலவு'} backHref="/money" />

      <main className="mx-auto max-w-md space-y-4 p-4 pb-10 text-lg">
        {error && <ErrorNote message={error} />}

        {step === 1 ? (
          <>
            <div className="grid grid-cols-2 gap-1 rounded-2xl bg-secondary p-1" role="group" aria-label="Type">
              {(['expense', 'income'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={type === t}
                  onClick={() => setType(t)}
                  className={`min-h-14 rounded-xl font-bold transition-colors ${
                    type === t ? (t === 'income' ? 'bg-ok text-white' : 'bg-destructive text-white') : 'text-muted-foreground'
                  }`}
                >
                  <Bi en={t === 'income' ? 'Came in' : 'Spent'} ta={t === 'income' ? 'வரவு' : 'செலவு'} className="items-center" />
                </button>
              ))}
            </div>

            <p className="px-1 font-semibold">
              Step 1 of 2 · How much? <span className="text-base font-medium text-muted-foreground">படி 1 · எவ்வளவு?</span>
            </p>
            <Keypad value={amount} onChange={setAmount} unit="₹" quick={QUICK[type]} decimal={false} />
            <button
              type="button"
              disabled={!(value > 0)}
              onClick={() => setStep(2)}
              className="flex h-16 w-full items-center justify-center gap-3 rounded-2xl bg-primary text-xl font-bold text-primary-foreground shadow-sm disabled:opacity-40"
            >
              <Bi en="Next" ta="அடுத்து" className="items-end" />
              <ArrowRight className="h-6 w-6" aria-hidden />
            </button>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3">
              <button type="button" onClick={() => setStep(1)} className="flex min-h-14 items-center gap-2 rounded-2xl bg-secondary px-4 text-xl font-bold tabular-nums">
                <ArrowLeft className="h-5 w-5" aria-hidden />
                {rupees(value)}
              </button>
              <span className="text-base text-muted-foreground">Step 2 of 2 · படி 2</span>
            </div>

            <p className="px-1 font-semibold">
              Tap what it was for. It saves. <span className="block text-base font-medium text-muted-foreground">எதற்கு? தொட்டால் சேமிக்கும்</span>
            </p>

            <div className="flex flex-wrap gap-2" role="group" aria-label="When">
              <button type="button" onClick={() => setDate(dayKey())} aria-pressed={date === dayKey()} className={chip(date === dayKey())}>
                Today · இன்று
              </button>
              <button type="button" onClick={() => setDate(yesterday())} aria-pressed={date === yesterday()} className={chip(date === yesterday())}>
                Yesterday · நேற்று
              </button>
              {date !== dayKey() && date !== yesterday() && <span className={`${chip(true)} inline-flex items-center`}>{dayLabel(date)}</span>}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {MONEY_CATEGORIES[type].map((c) => {
                const Icon = c.icon;
                return (
                  <button
                    key={c.en}
                    type="button"
                    disabled={saving !== null}
                    onClick={() => save(c.en)}
                    className={`flex h-[6.5rem] flex-col items-center justify-center gap-1 rounded-2xl px-1 text-center transition-all active:scale-[0.97] disabled:opacity-60 ${
                      saving === c.en ? 'bg-primary text-primary-foreground' : 'bg-card ring-2 ring-border'
                    }`}
                  >
                    {saving === c.en ? <Loader2 className="h-7 w-7 animate-spin" aria-hidden /> : <Icon className="h-7 w-7 text-primary" aria-hidden />}
                    <span className="w-full truncate text-base font-bold leading-tight">{c.en}</span>
                    <span className="w-full truncate text-sm font-medium opacity-80">{c.ta}</span>
                  </button>
                );
              })}
            </div>

            {noteOpen ? (
              <label className="block space-y-2">
                <span className="text-base font-semibold">Note (optional) · குறிப்பு</span>
                <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={80} className={fieldClass} />
              </label>
            ) : (
              <button type="button" onClick={() => setNoteOpen(true)} className="flex min-h-14 items-center gap-2 rounded-2xl px-2 font-semibold text-primary">
                <NotebookPen className="h-5 w-5" aria-hidden /> Add a note · குறிப்பு
              </button>
            )}
            <input type="date" value={date} max={dayKey()} onChange={(e) => setDate(e.target.value)} aria-label="Another date" className={fieldClass} />
          </>
        )}
      </main>
    </div>
  );
}

function AddMoneyPage() {
  return (
    <Suspense fallback={<BrandLoader />}>
      <AddMoneyContent />
    </Suspense>
  );
}

export default withAuth(AddMoneyPage);
