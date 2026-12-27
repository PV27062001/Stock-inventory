'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, Loader2, Minus, Pencil, Plus, Trash2 } from 'lucide-react';
import { BottomSheet, Bi, BiLabel, IconBadge, Keypad, pill } from '@/components/apps/shared';
import type { MoneyEntry } from '@/firebase/apps/household';
import { dayLabel, daysInMonth, monthStart, rupees } from '@/lib/dates';
import { moneyLabel } from '@/lib/household-labels';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** ₹380, ₹1.2k, ₹12k: short enough to fit under a day number. */
const short = (n: number) => (n >= 1000 ? `₹${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, '')}k` : `₹${Math.round(n)}`);

/**
 * The month as a calendar: each day shows what was spent that day and a small + when money came in. Tapping a day opens its sheet (DaySheet).
 */
export function MoneyCalendar({ month, entries, today, onPick }: { month: string; entries: MoneyEntry[]; today: string; onPick: (date: string) => void }) {
  const first = monthStart(month);
  const cells: (string | null)[] = [
    ...Array<null>(first.getDay()).fill(null),
    ...Array.from({ length: daysInMonth(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`),
  ];
  return (
    <div className="rounded-3xl bg-card px-1.5 py-3">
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
          const day = entries.filter((e) => e.date === date);
          const spent = day.filter((e) => e.type === 'expense').reduce((s, e) => s + e.amount, 0);
          const cameIn = day.some((e) => e.type === 'income');
          return (
            <button
              key={date}
              type="button"
              disabled={date > today}
              onClick={() => onPick(date)}
              aria-label={`${dayLabel(date)}: ${day.length ? `${day.length} entries, spent ${rupees(spent)}` : 'nothing entered'}`}
              className="flex h-16 flex-col items-center justify-center rounded-xl active:bg-background disabled:opacity-30"
            >
              <span
                className={`flex h-9 min-w-9 items-center justify-center gap-0.5 rounded-full text-lg font-semibold ${
                  date === today ? 'bg-primary px-1 text-primary-foreground' : ''
                }`}
              >
                {Number(date.slice(8))}
                {cameIn && (
                  <span className={`text-xs font-semibold ${date === today ? '' : 'text-ok'}`} aria-hidden>
                    +
                  </span>
                )}
              </span>
              <span className="h-5 text-sm font-semibold leading-5 text-muted-foreground tabular-nums">{spent > 0 ? short(spent) : ''}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * One day's entries: change an amount on the keypad, delete (the page offers Undo), or add
 * spending / income for that same day.
 */
export function DaySheet({
  date,
  entries,
  onClose,
  onChangeAmount,
  onDelete,
}: {
  date: string | null;
  entries: MoneyEntry[];
  onClose: () => void;
  onChangeAmount: (entry: MoneyEntry, amount: number) => Promise<void>;
  onDelete: (entry: MoneyEntry) => void;
}) {
  const [editing, setEditing] = useState<MoneyEntry | null>(null);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const day = date ? entries.filter((e) => e.date === date) : [];
  const spent = day.filter((e) => e.type === 'expense').reduce((s, e) => s + e.amount, 0);
  const cameIn = day.filter((e) => e.type === 'income').reduce((s, e) => s + e.amount, 0);
  const value = Number(text);

  const close = () => {
    setEditing(null);
    onClose();
  };

  const saveAmount = async () => {
    if (!editing || !(value > 0) || saving) return;
    setSaving(true);
    try {
      await onChangeAmount(editing, Math.round(value));
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={date !== null}
      title={date ? dayLabel(date) : ''}
      description={editing ? `Change ${moneyLabel(editing.type, editing.category).en}` : day.length ? `Spent ${rupees(spent)}${cameIn ? ` · came in ${rupees(cameIn)}` : ''}` : 'Nothing entered on this day'}
      onClose={close}
    >
      {editing ? (
        <div className="space-y-2">
          <Keypad value={text} onChange={setText} unit="₹" decimal={false} />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setEditing(null)} className={pill('outline', 'lg')}>
              <BiLabel en="Back" ta="பின்" />
            </button>
            <button
              type="button"
              onClick={saveAmount}
              disabled={!(value > 0) || saving}
              className={pill('filled', 'lg')}
            >
              {saving ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Check className="h-5 w-5" aria-hidden />}
              <Bi en="Save" ta="சேமி" className="items-start" />
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3 text-lg">
          {day.length > 0 && (
            <ul className="divide-y divide-border overflow-hidden rounded-3xl bg-card">
              {day.map((e) => {
                const l = moneyLabel(e.type, e.category);
                return (
                  <li key={e.id} className="flex min-h-16 items-center gap-2 py-2 pl-4 pr-1">
                    <IconBadge icon={l.icon} tone="muted" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{l.en}</span>
                      <span className="block truncate text-sm text-muted-foreground">{[l.ta, e.note].filter(Boolean).join(' · ')}</span>
                    </span>
                    <span className={`shrink-0 font-semibold tabular-nums ${e.type === 'income' ? 'text-ok' : ''}`}>
                      {e.type === 'income' ? '+' : '−'}
                      {rupees(e.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(e);
                        setText(String(e.amount));
                      }}
                      aria-label={`Change ${e.category} ${rupees(e.amount)}`}
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-primary active:bg-background"
                    >
                      <Pencil className="h-5 w-5" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(e)}
                      aria-label={`Delete ${e.category} ${rupees(e.amount)}`}
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-muted-foreground active:bg-background"
                    >
                      <Trash2 className="h-5 w-5" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Link
              href={`/money/add?type=expense&date=${date}`}
              className={`${pill('filled', 'lg')} px-2`}
            >
              <Minus className="h-5 w-5 shrink-0" aria-hidden />
              <Bi en="Spent" ta="செலவு" className="items-start" />
            </Link>
            <Link href={`/money/add?type=income&date=${date}`} className={`${pill('tonal', 'lg')} px-2`}>
              <Plus className="h-5 w-5 shrink-0" aria-hidden />
              <Bi en="Came in" ta="வரவு" className="items-start" />
            </Link>
          </div>
        </div>
      )}
    </BottomSheet>
  );
}
