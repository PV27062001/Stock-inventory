'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, Plus, Receipt } from 'lucide-react';
import { ModuleHeader } from '@/components/ui/module-header';
import { HeaderButton } from '@/components/ui/page-header';
import { withAuth } from '@/components/Auth/with-auth';
import { EmptyState, ErrorNote, IconBadge, ListGroup, LoadingNote, MonthSwitcher, NumberDialog, cardClass } from '@/components/apps/shared';
import { DoneScreen, useUndo } from '@/components/apps/feedback';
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
  const { show, bar } = useUndo();
  const [done, setDone] = useState<{ title: string; detail: string } | null>(null);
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
      setDone({ title: `${bill.name} paid`, detail: rupees(amount) });
      show(`${bill.name} paid ${rupees(amount)}`, async () => {
        await unpayBill(user.uid, bill.id, month);
        setPaid(bill, null);
      });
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
            <section aria-label="Bills summary" className={`${cardClass} p-5`}>
              <p className="text-sm font-medium text-muted-foreground">{monthLabel(month).split(' ')[0]} bills · பில்கள்</p>
              {toPay.length ? (
                <p className="mt-1 text-[2.5rem] font-semibold leading-tight tracking-tight tabular-nums">
                  {rupees(toPayAmount)} <span className="text-base font-normal tracking-normal text-muted-foreground">left to pay</span>
                </p>
              ) : (
                <p className="mt-1 text-[2.5rem] font-semibold leading-tight tracking-tight text-ok">All paid</p>
              )}
              <p className="mt-1 text-base text-muted-foreground">
                {rupees(paidTotal)} paid so far · {payments.length} of {bills.length} paid
              </p>
            </section>

            <ListGroup>
              {ordered.map((b) => {
                const paid = paidBy.get(b.id);
                const due = dueDate(b, month);
                const late = !paid && due < today;
                const l = billLabel(b.category);
                return (
                  <li key={b.id} className="flex min-h-16 items-center gap-3 py-2 pl-4 pr-3">
                    <IconBadge icon={paid ? Check : l.icon} tone={paid ? 'good' : late ? 'bad' : 'muted'} />
                    <Link href={`/money/bill?id=${b.id}`} className="flex min-h-14 min-w-0 flex-1 flex-col justify-center" aria-label={`Change ${b.name}`}>
                      <span className="truncate font-semibold">
                        {b.name}
                        {l.ta && <span className="text-base font-medium text-muted-foreground"> · {l.ta}</span>}
                      </span>
                      <span className={`text-sm ${paid ? 'text-ok' : late ? 'font-semibold text-destructive' : 'text-muted-foreground'}`}>
                        {paid ? 'Paid this month' : `${late ? 'Late, was due' : 'Due'} ${dayLabel(due)}`}
                      </span>
                    </Link>
                    <span className="shrink-0 font-semibold tabular-nums">{rupees(paid ? paid.amount : b.amount)}</span>
                    {paid ? (
                      <button type="button" onClick={() => unpay(b, paid)} className="min-h-12 shrink-0 rounded-full px-2 text-sm font-semibold text-muted-foreground">
                        Not paid?
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPaying(b)}
                        className="min-h-12 shrink-0 rounded-full bg-primary px-5 text-base font-semibold text-primary-foreground active:opacity-90"
                      >
                        Pay
                      </button>
                    )}
                  </li>
                );
              })}
            </ListGroup>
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
      <DoneScreen open={done !== null} title={done?.title ?? ''} detail={done?.detail} onClose={() => setDone(null)} />
      {bar}
    </div>
  );
}

export default withAuth(BillsPage);
