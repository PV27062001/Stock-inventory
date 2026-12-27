'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight, Plus, Receipt, Trash2 } from 'lucide-react';
import { ModuleHeader } from '@/components/ui/module-header';
import { withAuth } from '@/components/Auth/with-auth';
import { ErrorNote, IconBadge, ListGroup, LoadingNote, MonthSwitcher, Section, cardClass, pill, BiLabel } from '@/components/apps/shared';
import { useUndo } from '@/components/apps/feedback';
import { DaySheet, MoneyCalendar } from '@/components/apps/money-calendar';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import { addMoneyEntryNow, deleteMoneyEntry, updateMoneyEntry, type MoneyEntry } from '@/firebase/apps/household';
import { changeMonth, useMoneyMonth, withAmount, withEntry, withoutEntry } from '@/lib/money-store';
import { dayKey, dayLabel, monthKey, monthLabel, rupees } from '@/lib/dates';
import { moneyLabel } from '@/lib/household-labels';
import { MONEY_ADDED_KEY, type MoneyAdded } from '@/lib/money';
import { logger } from '@/lib/logger';

function MoneyPage() {
  const { user } = useAuthUser();
  const [month, setMonth] = useState(monthKey);
  // Kept between screens and app starts: shown at once, refreshed quietly (src/lib/money-store.ts).
  const { entries, bills, payments, loading, error: loadError, refresh: load } = useMoneyMonth(user?.uid, month);
  const [error, setError] = useState('');
  const setEntries = (fn: (prev: MoneyEntry[]) => MoneyEntry[]) => {
    if (user) changeMonth(user.uid, month, (d) => ({ ...d, entries: fn(d.entries) }));
  };
  const { show, bar } = useUndo();
  const [openDay, setOpenDay] = useState<string | null>(null);
  const today = dayKey();
  const isNow = month === monthKey();

  // The next screens are ready before they are tapped.
  const router = useRouter();
  useEffect(() => {
    router.prefetch('/money/add');
    router.prefetch('/money/bills');
    router.prefetch('/money/bill');
  }, [router]);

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
      const removing = deleteMoneyEntry(user.uid, id);
      changeMonth(user.uid, added.month ?? month, withoutEntry(id), removing);
      await removing;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  // Delete at once (the screen updates instantly, the save follows) and offer Undo.
  const remove = async (entry: MoneyEntry) => {
    if (!user) return;
    setError('');
    const deleting = deleteMoneyEntry(user.uid, entry.id);
    changeMonth(user.uid, month, withoutEntry(entry.id), deleting);
    const l = moneyLabel(entry.type, entry.category);
    show(`${l.en} ${rupees(entry.amount)} deleted`, async () => {
      const { id: _old, month: _m, ...rest } = entry;
      const { id, saved } = addMoneyEntryNow(user.uid, rest);
      changeMonth(user.uid, month, withEntry({ ...entry, id }), saved);
      await saved;
    });
    try {
      await deleting;
    } catch (err) {
      logger.error('Deleting money entry failed', err);
      changeMonth(user.uid, month, withEntry(entry));
      setError('Not deleted. Check the internet connection and try again.');
    }
  };

  const changeAmount = async (entry: MoneyEntry, amount: number) => {
    if (!user || amount === entry.amount) return;
    setError('');
    const changing = updateMoneyEntry(user.uid, entry.id, { amount });
    changeMonth(user.uid, month, withAmount(entry.id, amount), changing);
    const l = moneyLabel(entry.type, entry.category);
    show(`${l.en} changed to ${rupees(amount)}`, async () => {
      const back = updateMoneyEntry(user.uid, entry.id, { amount: entry.amount });
      changeMonth(user.uid, month, withAmount(entry.id, entry.amount), back);
      await back;
    });
    try {
      await changing;
    } catch (err) {
      logger.error('Changing money entry failed', err);
      changeMonth(user.uid, month, withAmount(entry.id, entry.amount));
      setError('Not changed. Check the internet connection and try again.');
    }
  };

  const monthName = monthLabel(month).split(' ')[0];

  const todayEntries = entries.filter((e) => e.date === today);
  const todayNet = todayEntries.reduce((s, e) => s + (e.type === 'income' ? e.amount : -e.amount), 0);
  const byCategory = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of entries) if (e.type === 'expense') m.set(e.category, (m.get(e.category) ?? 0) + e.amount);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [entries]);

  const entryRow = (e: MoneyEntry, showDate: boolean) => {
    const l = moneyLabel(e.type, e.category);
    return (
      <li key={e.id} className="flex min-h-16 items-center gap-3 py-2 pl-4 pr-2">
        <IconBadge icon={l.icon} tone="muted" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{l.en}</span>
          <span className="block truncate text-sm text-muted-foreground">
            {l.ta}
            {showDate ? `${l.ta ? ' · ' : ''}${e.date === today ? 'Today' : dayLabel(e.date)}` : ''}
            {e.note ? ` · ${e.note}` : ''}
          </span>
        </span>
        <span className={`shrink-0 font-semibold tabular-nums ${e.type === 'income' ? 'text-ok' : ''}`}>
          {e.type === 'income' ? '+' : '−'}
          {rupees(e.amount)}
        </span>
        <button
          type="button"
          onClick={() => remove(e)}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-muted-foreground active:bg-background"
          aria-label={`Delete ${e.category} ${rupees(e.amount)}`}
        >
          <Trash2 className="h-5 w-5" aria-hidden />
        </button>
      </li>
    );
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <ModuleHeader title="Money" subtitle="வரவு செலவு" />

      <main className="mx-auto max-w-md space-y-5 p-4 pb-32 text-lg">
        <MonthSwitcher month={month} onChange={setMonth} />
        {(error || loadError) && <ErrorNote message={error || loadError} onRetry={load} />}

        {loading ? (
          <LoadingNote />
        ) : (
          <>
            <section aria-label="Month summary" className={`${cardClass} p-5`}>
              <p className="text-sm font-medium text-muted-foreground">Spent in {monthName} · செலவு</p>
              <p className="mt-1 text-[2.5rem] font-semibold leading-tight tracking-tight tabular-nums">{rupees(totals.spent)}</p>
              {isNow && <p className="text-sm text-muted-foreground">{rupees(totals.spentToday)} today</p>}
              <div className="mt-4 grid grid-cols-2 gap-3">
                <p className="rounded-2xl bg-background p-3">
                  <span className="block text-sm text-muted-foreground">Came in · வரவு</span>
                  <span className="text-lg font-semibold tabular-nums text-ok">{rupees(totals.income)}</span>
                </p>
                <p className="rounded-2xl bg-background p-3">
                  <span className="block text-sm text-muted-foreground">{balance >= 0 ? 'Left · மீதம்' : 'Over · அதிகம்'}</span>
                  <span className={`text-lg font-semibold tabular-nums ${balance < 0 ? 'text-destructive' : ''}`}>
                    {balance < 0 ? '−' : ''}
                    {rupees(Math.abs(balance))}
                  </span>
                </p>
              </div>
            </section>

            <div className="grid grid-cols-2 gap-3">
              <Link href={`/money/add?type=expense&month=${month}`} className={`${pill('filled', 'lg')} px-3`}>
                <Plus className="h-5 w-5" aria-hidden />
                <BiLabel en="Spent" ta="செலவு" />
              </Link>
              <Link href={`/money/add?type=income&month=${month}`} className={`${pill('tonal', 'lg')} px-3`}>
                <Plus className="h-5 w-5" aria-hidden />
                <BiLabel en="Came in" ta="வரவு" />
              </Link>
            </div>

            {isNow && (
              <section aria-labelledby="today">
                <div className="mb-2 flex min-h-11 items-center justify-between gap-2 px-1">
                  <h2 id="today" className="text-base font-semibold">
                    Today · இன்று
                  </h2>
                  {todayEntries.length > 0 && (
                    <span className={`text-base font-semibold tabular-nums ${todayNet < 0 ? '' : 'text-ok'}`}>
                      {todayNet < 0 ? '−' : '+'}
                      {rupees(Math.abs(todayNet))}
                    </span>
                  )}
                </div>
                {todayEntries.length === 0 ? (
                  <p className={`${cardClass} p-5 text-base text-muted-foreground`}>Nothing entered today. Use Spent above.</p>
                ) : (
                  <ListGroup>{todayEntries.map((e) => entryRow(e, false))}</ListGroup>
                )}
              </section>
            )}

            {byCategory.length > 0 && (
              <Section title="Where it went · எங்கே போனது">
                <ListGroup>
                  {byCategory.map(([cat, amt]) => {
                    const l = moneyLabel('expense', cat);
                    return (
                      <li key={cat} className="flex min-h-16 items-center gap-3 px-4 py-3">
                        <IconBadge icon={l.icon} tone="muted" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{l.en}</span>
                          {l.ta && <span className="block truncate text-sm text-muted-foreground">{l.ta}</span>}
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums">{rupees(amt)}</span>
                      </li>
                    );
                  })}
                </ListGroup>
              </Section>
            )}

            <ListGroup>
              <li>
                <Link href="/money/bills" className="flex min-h-16 items-center gap-3 px-4 py-3 active:bg-background">
                  <IconBadge icon={Receipt} tone="muted" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold"><BiLabel en="Bills" ta="பில்கள்" align="start" /></span>
                    <span className={`block text-sm ${bills.length && totals.unpaidCount ? 'text-warn' : 'text-muted-foreground'}`}>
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

            <section aria-labelledby="calendar">
              <h2 id="calendar" className="mb-2 px-1 text-base font-semibold">
                {monthName} calendar · நாட்காட்டி
              </h2>
              <MoneyCalendar month={month} entries={entries} today={today} onPick={setOpenDay} />
              <p className="mt-2 px-1 text-base text-muted-foreground">Tap a day to see, change, delete or add its entries.</p>
            </section>

            <section aria-labelledby="entries">
              <h2 id="entries" className="mb-2 px-1 text-base font-semibold">
                {monthName} entries · பதிவுகள்
              </h2>
              {entries.length === 0 ? (
                <p className={`${cardClass} p-5 text-base text-muted-foreground`}>Nothing entered yet. Use Spent above.</p>
              ) : (
                <ListGroup>{entries.map((e) => entryRow(e, true))}</ListGroup>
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
