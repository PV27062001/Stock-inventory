'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { backTo } from '@/lib/nav-stack';
import { ArrowLeft, ArrowRight, Check, Loader2, NotebookPen } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { withAuth } from '@/components/Auth/with-auth';
import { BrandLoader } from '@/components/app/brand-loader';
import { Bi, BiLabel, ErrorNote, Keypad, chip, fieldClass, pill } from '@/components/apps/shared';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import { addMoneyEntryNow, type MoneyType } from '@/firebase/apps/household';
import { changeMonth, withEntry, withoutEntry } from '@/lib/money-store';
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
    // Instant: the entry goes into the kept month and the screen returns at once; the save follows
    // (and the entry is taken out again if the save fails).
    const entry = { type, amount: value, category, date, ...(note.trim() ? { note: note.trim() } : {}) };
    const month = date.slice(0, 7);
    const uid = user.uid;
    const { id, saved } = addMoneyEntryNow(uid, entry);
    changeMonth(uid, month, withEntry({ ...entry, id, month }), saved);
    saved.catch((err) => {
      logger.error('Saving money entry failed', err);
      changeMonth(uid, month, withoutEntry(id));
    });
    try {
      sessionStorage.setItem(MONEY_ADDED_KEY, JSON.stringify({ id, amount: value, category, type, month }));
    } catch {
      /* storage unavailable: saved, just without the Undo bar */
    }
    backTo(router, '/money');
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PageHeader title={isIncome ? 'Money came in' : 'Money spent'} subtitle={isIncome ? 'Money · வரவு' : 'Money · செலவு'} backHref="/money" />

      <main className="mx-auto max-w-md space-y-4 p-4 pb-10 text-lg">
        {error && <ErrorNote message={error} />}

        {step === 1 ? (
          <>
            <div className="flex overflow-hidden rounded-full border border-border" role="group" aria-label="Type">
              {(['expense', 'income'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={type === t}
                  onClick={() => setType(t)}
                  className={`flex min-h-12 flex-1 items-center justify-center gap-2 font-semibold transition-colors ${
                    type === t ? 'bg-tint text-tint-foreground' : 'text-muted-foreground'
                  }`}
                >
                  {type === t && <Check className="h-5 w-5" aria-hidden />}
                  <Bi en={t === 'income' ? 'Came in' : 'Spent'} ta={t === 'income' ? 'வரவு' : 'செலவு'} className="items-center" />
                </button>
              ))}
            </div>

            <p className="px-1 text-base font-semibold">
              How much? <span className="font-medium text-muted-foreground">எவ்வளவு?</span>
            </p>
            <Keypad value={amount} onChange={setAmount} unit="₹" quick={QUICK[type]} decimal={false} />
            <button type="button" disabled={!(value > 0)} onClick={() => setStep(2)} className={`${pill('filled', 'lg')} w-full`}>
              <Bi en="Next" ta="அடுத்து" className="items-end" />
              <ArrowRight className="h-6 w-6" aria-hidden />
            </button>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3">
              <button type="button" onClick={() => setStep(1)} className={`${pill('tonal')} tabular-nums`}>
                <ArrowLeft className="h-5 w-5" aria-hidden />
                {rupees(value)}
              </button>
              <span className="text-sm font-medium text-muted-foreground">Change · மாற்று</span>
            </div>

            <p className="px-1 text-base font-semibold">
              What for? Tap to save. <span className="block text-sm font-medium text-muted-foreground">எதற்கு? தொட்டால் சேமிக்கும்</span>
            </p>

            <div className="flex flex-wrap gap-2" role="group" aria-label="When">
              <button type="button" onClick={() => setDate(dayKey())} aria-pressed={date === dayKey()} className={chip(date === dayKey())}>
                <BiLabel en="Today" ta="இன்று" />
              </button>
              <button type="button" onClick={() => setDate(yesterday())} aria-pressed={date === yesterday()} className={chip(date === yesterday())}>
                <BiLabel en="Yesterday" ta="நேற்று" />
              </button>
              {date !== dayKey() && date !== yesterday() && <span className={`${chip(true)} inline-flex items-center`}>{dayLabel(date)}</span>}
            </div>

            <ul className="grid grid-cols-2 gap-2">
              {MONEY_CATEGORIES[type].map((c) => (
                <li key={c.en}>
                  <button
                    type="button"
                    disabled={saving !== null}
                    onClick={() => save(c.en)}
                    className="flex min-h-16 w-full items-center gap-2 rounded-2xl bg-card px-4 py-2 text-left active:bg-tint disabled:opacity-60"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{c.en}</span>
                      <span className="block truncate text-sm text-muted-foreground">{c.ta}</span>
                    </span>
                    {saving === c.en && <Loader2 className="h-5 w-5 shrink-0 animate-spin text-primary" aria-hidden />}
                  </button>
                </li>
              ))}
            </ul>

            {noteOpen ? (
              <label className="block space-y-2">
                <span className="text-base font-semibold">Note (optional) · குறிப்பு</span>
                <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={80} className={fieldClass} />
              </label>
            ) : (
              <button type="button" onClick={() => setNoteOpen(true)} className="flex min-h-14 items-center gap-2 rounded-xl px-2 font-semibold text-primary">
                <NotebookPen className="h-5 w-5" aria-hidden /> <BiLabel en="Add a note" ta="குறிப்பு" align="start" />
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
