'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, IndianRupee, Plus, Receipt } from 'lucide-react';
import { ModuleHeader } from '@/components/ui/module-header';
import { HeaderButton } from '@/components/ui/page-header';
import { withAuth } from '@/components/Auth/with-auth';
import { Bi, EmptyState, ErrorNote, LoadingNote, MonthSwitcher, NumberDialog, StatusBadge, useUndo } from '@/components/apps/shared';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import { getBillPayments, getBills, payBill, unpayBill, type Bill, type BillPayment } from '@/firebase/apps/household';
import { dayKey, dayLabel, daysInMonth, monthKey, monthLabel, rupees } from '@/lib/dates';
import { billLabel } from '@/lib/household-labels';
import { logger } from '@/lib/logger';

/** The bill's due date in a month, moved to the last day when the month is shorter. */
const dueDate = (bill: Bill, month: string) =>
  `${month}-${String(Math.min(bill.dueDay, daysInMonth(month))).padStart(2, '0')}`;

function BillsPage() {
  const { user } = useAuthUser();
  const [month, setMonth] = useState(monthKey);
  const [bills, setBills] = useState<Bill[]>([]);
  const [payments, setPayments] = useState<BillPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [paying, setPaying] = useState<Bill | null>(null);
  const { show, bar } = useUndo({ aboveNav: true });
  const today = dayKey();

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError('');
    try {
      const [b, p] = await Promise.all([getBills(user.uid), getBillPayments(user.uid, month)]);
      setBills(b);
      setPayments(p);
    } catch (err) {
      logger.error('Loading bills failed', err);
      setError('Bills could not be loaded. Check the internet connection.');
    } finally {
      setLoading(false);
    }
  }, [user, month]);

  useEffect(() => {
    load();
  }, [load]);

  const paidBy = useMemo(() => new Map(payments.map((p) => [p.billId, p])), [payments]);
  const toPay = bills.filter((b) => !paidBy.has(b.id));
  const toPayAmount = toPay.reduce((s, b) => s + b.amount, 0);
  const paidTotal = payments.reduce((s, p) => s + p.amount, 0);
  // Unpaid first (soonest due on top), then paid.
  const ordered = [...toPay, ...bills.filter((b) => paidBy.has(b.id))];

  const setPaid = (bill: Bill, payment: BillPayment | null) =>
    setPayments((prev) => [...prev.filter((p) => p.billId !== bill.id), ...(payment ? [payment] : [])]);

  const pay = async (bill: Bill, amount: number) => {
    if (!user) return;
    setError('');
    try {
      await payBill(user.uid, bill.id, month, amount);
      setPaid(bill, { id: `${bill.id}_${month}`, billId: bill.id, month, amount });
      setPaying(null);
      show(`${bill.name} paid ${rupees(amount)}`, async () => {
        await unpayBill(user.uid, bill.id, month);
        setPaid(bill, null);
      }, 'செலுத்தியது');
    } catch (err) {
      logger.error('Paying bill failed', err);
      setError(`${bill.name} was not saved. Check the internet connection and try again.`);
    }
  };

  const unpay = async (bill: Bill, was: BillPayment) => {
    if (!user) return;
    setError('');
    try {
      await unpayBill(user.uid, bill.id, month);
      setPaid(bill, null);
      show(`${bill.name} marked not paid`, async () => {
        await payBill(user.uid, bill.id, month, was.amount);
        setPaid(bill, was);
      });
    } catch (err) {
      logger.error('Undoing bill payment failed', err);
      setError('Not changed. Check the internet connection and try again.');
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <ModuleHeader title="Bills" subtitle="Money" right={<HeaderButton icon={Plus} label="Add" href="/money/bill" />} />

      <main className="mx-auto max-w-md space-y-3 p-4 pb-32 text-lg">
        <MonthSwitcher month={month} onChange={setMonth} />
        {error && <ErrorNote message={error} onRetry={load} />}

        {loading ? (
          <LoadingNote label="Loading bills…" />
        ) : bills.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No bills yet"
            text="Add each monthly bill once (EB, gas, rent, school fees). Every month you just tap Pay."
            action={{ label: 'Add bill', href: '/money/bill' }}
          />
        ) : (
          <>
            <div className="flex items-end justify-between gap-3 px-1">
              <p className="text-base text-muted-foreground">
                {monthLabel(month).split(' ')[0]} bills
                <span className="block text-sm">{rupees(paidTotal)} paid · பில்கள்</span>
              </p>
              {toPay.length ? (
                <p className="text-right">
                  <span className="text-[2rem] font-bold tabular-nums">{rupees(toPayAmount)}</span> <span className="text-base text-muted-foreground">left</span>
                </p>
              ) : (
                <StatusBadge tone="ok" en="All paid" ta="அனைத்தும்" />
              )}
            </div>

            {ordered.map((b) => {
              const paid = paidBy.get(b.id);
              const due = dueDate(b, month);
              const late = !paid && due < today;
              const l = billLabel(b.category);
              const Icon = l.icon;
              return (
                <article key={b.id} className={`rounded-3xl bg-card p-4 shadow-soft ${!paid ? (late ? 'ring-2 ring-destructive/70' : 'ring-2 ring-warn/60') : 'ring-1 ring-border/60'}`}>
                  <Link href={`/money/bill?id=${b.id}`} className="flex items-start gap-3" aria-label={`Change ${b.name}`}>
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary dark:bg-primary/20">
                      <Icon className="h-6 w-6" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xl font-bold leading-snug">{b.name}</span>
                      {l.ta && <span className="block truncate text-sm font-medium text-muted-foreground">{l.ta}</span>}
                      <span className={`block text-base ${late ? 'font-semibold text-destructive' : 'text-muted-foreground'}`}>
                        {paid ? `Paid this month` : `${late ? 'Was due' : 'Due'} ${dayLabel(due)}`}
                      </span>
                    </span>
                    <span className="shrink-0 text-[1.625rem] font-bold tabular-nums">{rupees(paid ? paid.amount : b.amount)}</span>
                  </Link>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    {paid ? (
                      <StatusBadge tone="ok" en="Paid" ta="செலுத்தியது" />
                    ) : late ? (
                      <StatusBadge tone="warn" en="Late" ta="தாமதம்" icon={AlertTriangle} />
                    ) : (
                      <StatusBadge tone="warn" en="Due" ta="நிலுவை" />
                    )}
                    {paid ? (
                      <button type="button" onClick={() => unpay(b, paid)} className="min-h-12 rounded-xl px-3 text-base font-semibold text-muted-foreground">
                        Not paid?
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPaying(b)}
                        className="ml-auto flex min-h-14 items-center gap-2 rounded-2xl bg-primary px-5 font-bold text-primary-foreground shadow-sm active:scale-[0.98]"
                      >
                        <IndianRupee className="h-5 w-5" aria-hidden />
                        <Bi en="Pay" ta="செலுத்து" className="items-start" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
            <p className="px-1 text-base text-muted-foreground">Tap a bill to change it. Paid bills count in this month&apos;s spending.</p>
          </>
        )}
      </main>

      <NumberDialog
        open={paying !== null}
        title={paying ? `Pay ${paying.name}` : ''}
        description="Change the amount if this month's bill is different."
        initial={paying?.amount}
        unit="₹"
        saveLabel="Paid"
        saveTa="செலுத்தியது"
        onSave={(v) => (paying ? pay(paying, v) : undefined)}
        onClose={() => setPaying(null)}
      />
      {bar}
    </div>
  );
}

export default withAuth(BillsPage);
