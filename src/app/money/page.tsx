'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Plus, Receipt, Trash2 } from 'lucide-react';
import { ModuleHeader } from '@/components/ui/module-header';
import { withAuth } from '@/components/Auth/with-auth';
import { Bi, ErrorNote, IconBadge, ListGroup, LoadingNote, MonthSwitcher, useUndo } from '@/components/apps/shared';
import { DaySheet, MoneyCalendar } from '@/components/apps/money-calendar';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import {
  addMoneyEntry,
  deleteMoneyEntry,
  getBillPayments,
  getBills,
  getMoneyMonth,
  updateMoneyEntry,
  type Bill,
  type BillPayment,
  type MoneyEntry,
} from '@/firebase/apps/household';
import { dayKey, dayLabel, monthKey, monthLabel, rupees } from '@/lib/dates';
import { moneyLabel } from '@/lib/household-labels';
import { MONEY_ADDED_KEY, type MoneyAdded } from '@/lib/money';
import { logger } from '@/lib/logger';

function MoneyPage() {
  const { user } = useAuthUser();
  const [month, setMonth] = useState(monthKey);
  const [entries, setEntries] = useState<MoneyEntry[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [payments, setPayments] = useState<BillPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { show, bar } = useUndo({ aboveNav: true });
  const [openDay, setOpenDay] = useState<string | null>(null);
  const today = dayKey();
  const isNow = month === monthKey();

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError('');
    try {
      const [e, b, p] = await Promise.all([getMoneyMonth(user.uid, month), getBills(user.uid), getBillPayments(user.uid, month)]);
      setEntries(e);
      setBills(b);
      setPayments(p);
    } catch (err) {
      logger.error('Loading money failed', err);
      setError('This month could not be loaded. Check the internet connection.');
    } finally {
      setLoading(false);
    }
  }, [user, month]);

  useEffect(() => {
    load();
  }, [load]);

  // Coming back from Add: say what was saved and offer Undo.
  useEffect(() => {
    if (!user) return;
    let added: MoneyAdded | null = null;
    try {
      added = JSON.parse(sessionStorage.getItem(MONEY_ADDED_KEY) || 'null');
      sessionStorage.removeItem(MONEY_ADDED_KEY);
    } catch {
      /* storage unavailable: no Undo bar, the entry is still saved */
    }
    if (!added) return;
    const { id, amount, category, type } = added;
    const l = moneyLabel(type, category);
    show(`${rupees(amount)} ${l.en} saved`, async () => {
      await deleteMoneyEntry(user.uid, id);
      setEntries((prev) => prev.filter((e) => e.id !== id));
    }, l.ta ? `${l.ta} சேமித்தது` : undefined);
  }, [user, show]);

  const totals = useMemo(() => {
    const income = entries.filter((e) => e.type === 'income').reduce((s, e) => s + e.amount, 0);
    const spentEntries = entries.filter((e) => e.type === 'expense').reduce((s, e) => s + e.amount, 0);
    const spentToday = entries.filter((e) => e.type === 'expense' && e.date === today).reduce((s, e) => s + e.amount, 0);
    const billsPaid = payments.reduce((s, p) => s + p.amount, 0);
    const paidIds = new Set(payments.map((p) => p.billId));
    const unpaid = bills.filter((b) => !paidIds.has(b.id));
    return {
      income,
      spentToday,
      spent: spentEntries + billsPaid,
      billsPaid,
      unpaidCount: unpaid.length,
      unpaidAmount: unpaid.reduce((s, b) => s + b.amount, 0),
    };
  }, [entries, payments, bills, today]);
  const balance = totals.income - totals.spent;

  // Delete at once and offer Undo, instead of asking first.
  const remove = async (entry: MoneyEntry) => {
    if (!user) return;
    setError('');
    try {
      await deleteMoneyEntry(user.uid, entry.id);
      setEntries((prev) => prev.filter((e) => e.id !== entry.id));
      const l = moneyLabel(entry.type, entry.category);
      show(`${l.en} ${rupees(entry.amount)} deleted`, async () => {
        const { id: _old, month: _m, ...rest } = entry;
        const id = await addMoneyEntry(user.uid, rest);
        setEntries((prev) => [...prev, { ...entry, id }].sort((a, b) => b.date.localeCompare(a.date)));
      }, 'நீக்கப்பட்டது');
    } catch (err) {
      logger.error('Deleting money entry failed', err);
      setError('Not deleted. Check the internet connection and try again.');
    }
  };

  const changeAmount = async (entry: MoneyEntry, amount: number) => {
    if (!user || amount === entry.amount) return;
    setError('');
    try {
      await updateMoneyEntry(user.uid, entry.id, { amount });
      setEntries((prev) => prev.map((e) => (e.id === entry.id ? { ...e, amount } : e)));
      const l = moneyLabel(entry.type, entry.category);
      show(`${l.en} changed to ${rupees(amount)}`, async () => {
        await updateMoneyEntry(user.uid, entry.id, { amount: entry.amount });
        setEntries((prev) => prev.map((e) => (e.id === entry.id ? { ...e, amount: entry.amount } : e)));
      }, 'மாற்றப்பட்டது');
    } catch (err) {
      logger.error('Changing money entry failed', err);
      setError('Not changed. Check the internet connection and try again.');
    }
  };

  const monthName = monthLabel(month).split(' ')[0];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <ModuleHeader title="Money" subtitle="வரவு செலவு" />

      <main className="mx-auto max-w-md space-y-4 p-4 pb-32 text-lg">
        <MonthSwitcher month={month} onChange={setMonth} />
        {error && <ErrorNote message={error} onRetry={load} />}

        {loading ? (
          <LoadingNote />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-3xl bg-card p-4 shadow-soft ring-1 ring-border/60">
                <p className="text-base text-muted-foreground">{isNow ? 'Spent today' : 'Came in'}</p>
                <p className="text-[1.75rem] font-bold leading-tight tabular-nums">{rupees(isNow ? totals.spentToday : totals.income)}</p>
              </div>
              <div className="rounded-3xl bg-card p-4 shadow-soft ring-1 ring-border/60">
                <p className="text-base text-muted-foreground">Spent in {monthName}</p>
                <p className="text-[1.75rem] font-bold leading-tight tabular-nums">{rupees(totals.spent)}</p>
              </div>
            </div>

            <p className="px-1 text-base">
              <span className="text-muted-foreground">Came in </span>
              <b className="text-ok tabular-nums">{rupees(totals.income)}</b>
              <span className="text-muted-foreground"> · {balance >= 0 ? 'Left ' : 'Over by '}</span>
              <b className={`tabular-nums ${balance >= 0 ? '' : 'text-destructive'}`}>{rupees(Math.abs(balance))}</b>
            </p>

            <Link
              href={`/money/add?type=expense&month=${month}`}
              className="flex h-20 w-full items-center justify-center gap-3 rounded-2xl bg-primary text-[1.375rem] font-bold text-primary-foreground shadow-md active:scale-[0.99]"
            >
              <Plus className="h-8 w-8" aria-hidden />
              <Bi en="Add spending" ta="செலவு சேர்" className="items-start" />
            </Link>
            <Link
              href={`/money/add?type=income&month=${month}`}
              className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-secondary font-semibold active:scale-[0.99]"
            >
              <Plus className="h-5 w-5" aria-hidden />
              <Bi en="Add income" ta="வரவு சேர்" className="items-start" />
            </Link>

            <section aria-labelledby="calendar">
              <h2 id="calendar" className="mb-2 px-1 font-semibold">
                {monthName} calendar <span className="text-base font-medium text-muted-foreground">நாட்காட்டி</span>
              </h2>
              <MoneyCalendar month={month} entries={entries} today={today} onPick={setOpenDay} />
              <p className="mt-2 px-1 text-base text-muted-foreground">Tap a day to see, change, delete or add its entries.</p>
            </section>

            <ListGroup>
              <li>
                <Link href="/money/bills" className="flex min-h-[4.5rem] items-center gap-3 px-4 py-3 active:bg-secondary">
                  <IconBadge icon={Receipt} tone={bills.length && totals.unpaidCount ? 'bad' : 'primary'} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">Bills · பில்கள்</span>
                    <span className="block text-base text-muted-foreground">
                      {bills.length === 0
                        ? 'Add your monthly bills (EB, gas, rent…)'
                        : totals.unpaidCount === 0
                          ? `All ${bills.length} paid · ${rupees(totals.billsPaid)}`
                          : `${totals.unpaidCount} to pay · ${rupees(totals.unpaidAmount)}`}
                    </span>
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            </ListGroup>

            <section aria-labelledby="entries">
              <h2 id="entries" className="mb-2 px-1 font-semibold">
                {monthName} entries <span className="text-base font-medium text-muted-foreground">பதிவுகள்</span>
              </h2>
              {entries.length === 0 ? (
                <p className="rounded-3xl bg-card p-5 text-base text-muted-foreground shadow-soft ring-1 ring-border/60">
                  Nothing entered yet. Use Add spending above.
                </p>
              ) : (
                <ListGroup>
                  {entries.map((e) => {
                    const l = moneyLabel(e.type, e.category);
                    return (
                      <li key={e.id} className="flex min-h-[4.5rem] items-center gap-3 py-2 pl-4 pr-2">
                        <IconBadge icon={l.icon} tone={e.type === 'income' ? 'good' : 'primary'} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">
                            {l.en}
                            {l.ta && <span className="text-base font-medium text-muted-foreground"> · {l.ta}</span>}
                          </span>
                          <span className="block truncate text-base text-muted-foreground">
                            {e.date === today ? 'Today' : dayLabel(e.date)}
                            {e.note ? ` · ${e.note}` : ''}
                          </span>
                        </span>
                        <span className={`shrink-0 font-bold tabular-nums ${e.type === 'income' ? 'text-ok' : ''}`}>
                          {e.type === 'income' ? '+' : '−'}
                          {rupees(e.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => remove(e)}
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors active:bg-secondary"
                          aria-label={`Delete ${e.category} ${rupees(e.amount)}`}
                        >
                          <Trash2 className="h-5 w-5" aria-hidden />
                        </button>
                      </li>
                    );
                  })}
                </ListGroup>
              )}
            </section>
          </>
        )}
      </main>
      <DaySheet date={openDay} entries={entries} onClose={() => setOpenDay(null)} onChangeAmount={changeAmount} onDelete={remove} />
      {bar}
    </div>
  );
}

export default withAuth(MoneyPage);
