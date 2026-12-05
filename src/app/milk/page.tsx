'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Ban, CalendarDays, ChevronRight, Loader2, Milk, Pencil, Settings2 } from 'lucide-react';
import { ModuleHeader } from '@/components/ui/module-header';
import { withAuth } from '@/components/Auth/with-auth';
import { Bi, EmptyState, ErrorNote, IconBadge, ListGroup, LoadingNote, NumberDialog, StatusBadge, useUndo } from '@/components/apps/shared';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import {
  clearMilkDay,
  getMilkMonth,
  getMilkPayment,
  getMilkSettings,
  setMilkDay,
  type MilkEntry,
  type MilkPayment,
  type MilkSettings,
} from '@/firebase/apps/household';
import { dayKey, dayLabel, monthKey, monthLabel, rupees } from '@/lib/dates';
import { litreText, litres } from '@/lib/milk';
import { logger } from '@/lib/logger';

// The four amounts people actually buy; anything else goes through "Other".
const PRESETS = [0.5, 1, 1.5, 2];
const WEEK_DAYS = 6;

const daysBefore = (today: string, n: number) =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(`${today}T12:00:00`);
    d.setDate(d.getDate() - (i + 1));
    return dayKey(d);
  });

function MilkPage() {
  const { user } = useAuthUser();
  const today = dayKey();
  const month = monthKey();
  const week = useMemo(() => daysBefore(today, WEEK_DAYS), [today]);
  const [settings, setSettings] = useState<MilkSettings | null>(null);
  // The day the big buttons save: today, or a day picked from the week list.
  const [selected, setSelected] = useState(today);
  const [entries, setEntries] = useState<Map<string, MilkEntry>>(new Map());
  const [payment, setPayment] = useState<MilkPayment | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [savingValue, setSavingValue] = useState<number | null>(null);
  const [otherOpen, setOtherOpen] = useState(false);
  const { show, bar } = useUndo();

  const load = useCallback(async () => {
    if (!user) return;
    setError('');
    try {
      // The week list can reach back into last month.
      const months = [...new Set([month, ...week.map((d) => d.slice(0, 7))])];
      const [s, p, ...lists] = await Promise.all([getMilkSettings(user.uid), getMilkPayment(user.uid, month), ...months.map((m) => getMilkMonth(user.uid, m))]);
      setSettings(s);
      setPayment(p);
      setEntries(new Map(lists.flat().map((e) => [e.date, e])));
    } catch (err) {
      logger.error('Loading milk failed', err);
      setError('Milk details could not be loaded. Check the internet connection.');
    } finally {
      setLoaded(true);
    }
  }, [user, month, week]);

  useEffect(() => {
    load();
  }, [load]);

  const monthEntries = [...entries.values()].filter((e) => e.month === month);
  const totalLitres = monthEntries.reduce((s, e) => s + e.litres, 0);
  const totalAmount = Math.round(monthEntries.reduce((s, e) => s + e.litres * e.rate, 0) * 100) / 100;
  const entry = entries.get(selected);
  const isToday = selected === today;

  const putLocal = (date: string, value: MilkEntry | undefined) =>
    setEntries((prev) => {
      const next = new Map(prev);
      if (value) next.set(date, value);
      else next.delete(date);
      return next;
    });

  const saveDay = async (l: number) => {
    if (!user || !settings || savingValue !== null) return;
    const date = selected;
    const before = entries.get(date);
    setSavingValue(l);
    setError('');
    try {
      // Keep the rate the day was first saved with, so a later price change never rewrites old bills.
      const rate = before?.rate ?? settings.rate;
      await setMilkDay(user.uid, date, l, rate);
      putLocal(date, { id: date, date, month: date.slice(0, 7), litres: l, rate });
      setOtherOpen(false);
      const what = l > 0 ? `${litres(l)} saved` : 'No milk saved';
      show(isToday ? what : `${dayLabel(date)}: ${what}`, async () => {
        if (before) await setMilkDay(user.uid, date, before.litres, before.rate);
        else await clearMilkDay(user.uid, date);
        putLocal(date, before);
      }, l > 0 ? `${litreText(l)} லி சேமித்தது` : 'பால் இல்லை');
    } catch (err) {
      logger.error('Saving milk failed', err);
      setError(`${dayLabel(date)} was not saved. Check the internet connection and tap again.`);
    } finally {
      setSavingValue(null);
    }
  };

  const pickDay = (date: string) => {
    setSelected(date);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <ModuleHeader title="Milk" subtitle="பால் கணக்கு" />

      {!loaded ? (
        <LoadingNote label="Loading milk…" />
      ) : !settings ? (
        <main className="mx-auto max-w-md p-4">
          {error ? (
            <ErrorNote message={error} onRetry={load} />
          ) : (
            <EmptyState
              icon={Milk}
              title="Set up your milk once"
              text="Enter the price per litre and how much milk usually comes. Then it is one tap a day."
              action={{ label: 'Set up milk', href: '/milk/settings' }}
            />
          )}
        </main>
      ) : (
        <main className="mx-auto max-w-md space-y-5 p-4 pb-28 text-lg">
          {error && <ErrorNote message={error} onRetry={load} />}

          <section aria-label="Selected day">
            <p className="px-1 text-base font-medium text-muted-foreground">
              {isToday ? `Today · ${dayLabel(selected)} · இன்று` : dayLabel(selected)}
            </p>
            <div className="mt-2 flex items-center justify-between gap-3 rounded-3xl bg-card p-4 shadow-soft ring-1 ring-border/60">
              <div className="min-w-0">
                <p className="text-[2.75rem] font-bold leading-none tabular-nums">{entry ? (entry.litres > 0 ? litres(entry.litres) : 'No milk') : '0 L'}</p>
                <p className="mt-1 truncate text-base text-muted-foreground">
                  {entry && entry.litres > 0
                    ? `${rupees(Math.round(entry.litres * entry.rate * 100) / 100)} · ${settings.supplier}, ${rupees(entry.rate)}/L`
                    : entry
                      ? settings.supplier
                      : 'Not given yet'}
                </p>
              </div>
              {entry ? <StatusBadge tone="ok" en="Saved" ta="சேமித்தது" /> : <StatusBadge tone="warn" en="Due" ta="நிலுவை" />}
            </div>
            {!isToday && (
              <button type="button" onClick={() => setSelected(today)} className="mt-2 min-h-14 w-full rounded-2xl bg-secondary font-semibold">
                Back to today · இன்று
              </button>
            )}
          </section>

          <section aria-labelledby="how-much">
            <h2 id="how-much" className="px-1 font-semibold">
              {isToday ? 'How much today?' : 'How much that day?'} <span className="text-base font-medium text-muted-foreground">எவ்வளவு?</span>
            </h2>
            <div className="mt-2 grid grid-cols-2 gap-3" role="group" aria-label="Litres">
              {PRESETS.map((l) => {
                const active = entry?.litres === l;
                return (
                  <button
                    key={l}
                    type="button"
                    aria-pressed={active}
                    disabled={savingValue !== null}
                    onClick={() => saveDay(l)}
                    className={`relative flex h-20 items-center justify-center rounded-2xl text-[2rem] font-bold tabular-nums transition-all active:scale-[0.97] ${
                      active ? 'bg-primary text-primary-foreground shadow-md' : 'bg-card ring-2 ring-primary/35'
                    }`}
                  >
                    {savingValue === l ? <Loader2 className="h-7 w-7 animate-spin" aria-hidden /> : litres(l)}
                    {settings.defaultLitres === l && !active && (
                      <span className="absolute right-2 top-1.5 text-xs font-semibold text-muted-foreground">usual</span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={savingValue !== null}
                onClick={() => setOtherOpen(true)}
                aria-pressed={!!entry && entry.litres > 0 && !PRESETS.includes(entry.litres)}
                className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-secondary px-3 font-semibold"
              >
                <Pencil className="h-5 w-5 shrink-0" aria-hidden />
                {entry && entry.litres > 0 && !PRESETS.includes(entry.litres) ? <Bi en={litres(entry.litres)} ta="மாற்று" /> : <Bi en="Other" ta="மற்றவை" />}
              </button>
              <button
                type="button"
                disabled={savingValue !== null}
                onClick={() => saveDay(0)}
                aria-pressed={entry?.litres === 0}
                className={`flex min-h-14 items-center justify-center gap-2 rounded-2xl px-3 font-semibold ${
                  entry?.litres === 0 ? 'bg-primary text-primary-foreground' : 'bg-secondary'
                }`}
              >
                <Ban className="h-5 w-5 shrink-0" aria-hidden />
                <Bi en="No milk" ta="பால் இல்லை" />
              </button>
            </div>
          </section>

          <Link href="/milk/month" className="grid grid-cols-2 gap-3" aria-label={`${monthLabel(month)}: ${litres(totalLitres)}, ${payment ? 'paid' : 'to pay'} ${rupees(totalAmount)}. Open the full month`}>
            <div className="rounded-3xl bg-card p-4 shadow-soft ring-1 ring-border/60">
              <p className="text-base text-muted-foreground">{monthLabel(month).split(' ')[0]}</p>
              <p className="text-[2rem] font-bold leading-tight tabular-nums">{litres(totalLitres)}</p>
            </div>
            <div className="rounded-3xl bg-card p-4 shadow-soft ring-1 ring-border/60">
              <p className="text-base text-muted-foreground">{payment ? 'Paid · செலுத்தியது' : 'To pay · செலுத்த'}</p>
              <p className={`text-[2rem] font-bold leading-tight tabular-nums ${payment ? 'text-ok' : ''}`}>{rupees(totalAmount)}</p>
            </div>
          </Link>

          <section aria-labelledby="this-week">
            <h2 id="this-week" className="px-1 font-semibold">
              This week <span className="text-base font-medium text-muted-foreground">இந்த வாரம்</span>
            </h2>
            <ListGroup>
              {week.map((date) => {
                const e = entries.get(date);
                return (
                  <li key={date}>
                    <button
                      type="button"
                      onClick={() => pickDay(date)}
                      aria-pressed={selected === date}
                      className={`flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left active:bg-secondary ${selected === date ? 'bg-primary/10' : ''}`}
                    >
                      <span className="min-w-0 flex-1 truncate">{dayLabel(date)}</span>
                      <span className="w-20 text-right font-bold tabular-nums">{e ? (e.litres > 0 ? litres(e.litres) : '—') : ''}</span>
                      <span className="w-24 text-right text-base text-muted-foreground tabular-nums">
                        {e ? (e.litres > 0 ? rupees(Math.round(e.litres * e.rate * 100) / 100) : 'No milk') : 'Not entered'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ListGroup>
            <p className="mt-2 px-1 text-base text-muted-foreground">Tap a day to change it.</p>
          </section>

          <ListGroup>
            <li>
              <Link href="/milk/month" className="flex min-h-16 items-center gap-3 px-4 py-3 active:bg-secondary">
                <IconBadge icon={CalendarDays} />
                <Bi en="Full month & bill" ta="மாத கணக்கு" className="flex-1 font-semibold" />
                <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
            <li>
              <Link href="/milk/settings" className="flex min-h-16 items-center gap-3 px-4 py-3 active:bg-secondary">
                <IconBadge icon={Settings2} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{settings.supplier}</span>
                  <span className="block text-base text-muted-foreground">
                    {rupees(settings.rate)} a litre · usually {litres(settings.defaultLitres)}
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          </ListGroup>
        </main>
      )}

      <NumberDialog
        open={otherOpen}
        title={isToday ? 'Litres today' : `Litres on ${dayLabel(selected)}`}
        description={isToday ? 'இன்றைய லிட்டர்' : undefined}
        initial={entry?.litres || undefined}
        unit="L"
        onSave={(v) => saveDay(v)}
        onClose={() => setOtherOpen(false)}
      />
      {bar}
    </div>
  );
}

export default withAuth(MilkPage);
