'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Bell, Check, ChevronRight, Loader2, Milk, Settings2 } from 'lucide-react';
import { HeaderButton } from '@/components/ui/page-header';
import { ModuleHeader } from '@/components/ui/module-header';
import { EmptyState, ErrorNote, IconBadge, ListGroup, LoadingNote, NumberDialog, cardClass, pill } from '@/components/apps/shared';
import { DoneScreen, useUndo } from '@/components/apps/feedback';
import { MilkWeek } from '@/components/apps/milk-calendar';
import { MilkBottle } from '@/components/apps/milk-bottle';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import {
  clearMilkDay,
  getMilkMonth,
  getMilkSettings,
  saveMilkSettings,
  setMilkDay,
  type MilkEntry,
  type MilkSettings,
} from '@/firebase/apps/household';
import { dayKey, dayLabel, monthKey, monthLabel, rupees, timeLabel } from '@/lib/dates';
import { litres } from '@/lib/milk';
import { logger } from '@/lib/logger';

// The amounts people actually buy; anything else goes through "Other".
const PRESETS = [0.5, 0.75, 1, 1.5];
const round2 = (n: number) => Math.round(n * 100) / 100;

/** The daily reminder row reads the phone's reminder settings (set in Settings, Reminders). */
function useMilkReminder() {
  const [r, setR] = useState<{ on: boolean; time: string }>({ on: true, time: '07:30' });
  useEffect(() => {
    try {
      const m = JSON.parse(localStorage.getItem('reminders-v1') ?? '{}')?.milk;
      setR({ on: m?.on !== false, time: typeof m?.time === 'string' && /^\d\d:\d\d$/.test(m.time) ? m.time : '07:30' });
    } catch {
      /* no saved reminder settings: show the defaults */
    }
  }, []);
  return r;
}

function MilkPage() {
  const { user } = useAuthUser();
  const router = useRouter();
  const params = useSearchParams();
  const today = dayKey();
  const month = monthKey();
  const reminder = useMilkReminder();
  const [settings, setSettings] = useState<MilkSettings | null>(null);
  const [entries, setEntries] = useState<Map<string, MilkEntry>>(new Map());
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState<number | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [done, setDone] = useState<{ title: string; detail?: string } | null>(null);
  const { show, bar } = useUndo();
  const handledLink = useRef(false);

  const load = useCallback(async () => {
    if (!user) return;
    setError('');
    try {
      const [s, list] = await Promise.all([getMilkSettings(user.uid), getMilkMonth(user.uid, month)]);
      setSettings(s);
      setEntries(new Map(list.map((e) => [e.date, e])));
    } catch (err) {
      logger.error('Loading milk failed', err);
      setError('Milk details could not be loaded. Check the internet connection.');
    } finally {
      setLoaded(true);
    }
  }, [user, month]);

  useEffect(() => {
    load();
  }, [load]);

  const putLocal = (date: string, value: MilkEntry | undefined) =>
    setEntries((prev) => {
      const next = new Map(prev);
      if (value) next.set(date, value);
      else next.delete(date);
      return next;
    });

  const saveDay = useCallback(
    async (date: string, l: number, tick = false) => {
      if (!user || !settings) return;
      const before = entries.get(date);
      setSaving(l);
      setError('');
      try {
        // Keep the rate the day was first saved with, so a later price change never rewrites old bills.
        const rate = before?.rate ?? settings.rate;
        await setMilkDay(user.uid, date, l, rate);
        putLocal(date, { id: date, date, month: date.slice(0, 7), litres: l, rate });
        setEditing(null);
        const what = l > 0 ? `${litres(l)} saved` : 'No milk saved';
        if (tick) setDone({ title: what, detail: dayLabel(date) });
        show(date === today ? what : `${dayLabel(date)}: ${what}`, async () => {
          if (before) await setMilkDay(user.uid, date, before.litres, before.rate);
          else await clearMilkDay(user.uid, date);
          putLocal(date, before);
        });
      } catch (err) {
        logger.error('Saving milk failed', err);
        setError(`${dayLabel(date)} was not saved. Check the internet connection and tap again.`);
      } finally {
        setSaving(null);
      }
    },
    [user, settings, entries, today, show],
  );

  // Deep link /milk?add=default (from the reminder): save today's usual amount once, then go to /milk.
  useEffect(() => {
    if (!loaded || handledLink.current || params?.get('add') !== 'default') return;
    handledLink.current = true;
    const finish = () => router.replace('/milk');
    if (!settings) return finish();
    const t = entries.get(today);
    if (t && t.litres === settings.defaultLitres) {
      setDone({ title: `${litres(t.litres)} saved`, detail: dayLabel(today) });
      return finish();
    }
    saveDay(today, settings.defaultLitres, true).finally(finish);
  }, [loaded, params, settings, entries, today, saveDay, router]);

  const makeUsual = async (l: number) => {
    if (!user || !settings) return;
    const before = settings;
    try {
      const next = { ...settings, defaultLitres: l };
      await saveMilkSettings(user.uid, next);
      setSettings(next);
      show(`${litres(l)} is now your usual`, async () => {
        await saveMilkSettings(user.uid, before);
        setSettings(before);
      });
    } catch (err) {
      logger.error('Saving the usual milk failed', err);
      setError('The usual amount was not saved. Check the internet connection and try again.');
    }
  };

  const monthEntries = useMemo(() => [...entries.values()], [entries]);
  const monthLitres = monthEntries.reduce((s, e) => s + e.litres, 0);
  const monthAmount = round2(monthEntries.reduce((s, e) => s + e.litres * e.rate, 0));
  const entry = entries.get(today);
  const usual = settings?.defaultLitres ?? 0;
  const savedToday = !!entry; // anything saved for today (incl. "no milk"), not only the usual amount
  const todayAmount = entry ? entry.litres : usual; // what the bottle + big number show for today
  const busy = saving !== null;
  const chosen = (l: number) => entry?.litres === l;
  const other = !!entry && entry.litres > 0 && !PRESETS.includes(entry.litres);
  const choice = (active: boolean) =>
    `flex h-14 items-center justify-center gap-2 rounded-2xl px-3 text-xl font-semibold tabular-nums disabled:opacity-60 ${
      active ? 'bg-tint text-tint-foreground' : 'bg-card text-foreground'
    }`;
  // The last seven days, ending today, for the week strip.
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(`${today}T12:00:00`);
    d.setDate(d.getDate() - (6 - i));
    return dayKey(d);
  });

  return (
    <div className="min-h-screen bg-background text-foreground">
      <ModuleHeader title="Milk" subtitle="பால் கணக்கு" right={<HeaderButton icon={Settings2} label="Setup" href="/milk/settings" />} />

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
        <main className="mx-auto max-w-md space-y-4 p-4 pb-28 text-lg">
          {error && <ErrorNote message={error} onRetry={load} />}

          <Link href="/milk/month" aria-label="Bill and full month" className={`${cardClass} flex items-center gap-3 p-5 active:opacity-80`}>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-muted-foreground">{monthLabel(month)} bill · மாத கணக்கு</span>
              <span className="mt-1 block text-[2.25rem] font-semibold leading-tight tracking-tight tabular-nums">{rupees(monthAmount)}</span>
              <span className="block text-sm text-muted-foreground">
                {litres(monthLitres)} · {monthEntries.filter((e) => e.litres > 0).length} days
              </span>
            </span>
            <span className="rounded-lg bg-background px-2.5 py-1 text-sm font-semibold text-warn">To pay</span>
            <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
          </Link>

          <div className="flex items-center justify-between px-1">
            <h2 className="text-base font-semibold">Today · இன்று</h2>
            <span className={`text-sm font-semibold ${entry ? 'text-ok' : 'text-warn'}`}>
              {entry ? (entry.litres > 0 ? `${litres(entry.litres)} saved · ${rupees(round2(entry.litres * entry.rate))}` : 'No milk') : 'Not saved yet · இன்று பதிவு இல்லை'}
            </span>
          </div>

          <section aria-label="Today" className={`flex items-center gap-4 rounded-3xl p-5 ${savedToday ? 'bg-tint text-tint-foreground' : 'bg-card'}`}>
            <MilkBottle litres={todayAmount} />
            <div className="min-w-0 flex-1">
              <p className="text-[2.5rem] font-semibold leading-tight tracking-tight tabular-nums">
                {todayAmount > 0 ? litres(todayAmount) : 'No milk'}
              </p>
              <p className={`text-sm font-medium ${savedToday ? '' : 'text-muted-foreground'}`}>
                {savedToday ? '✓ Saved today · இன்று சேர்த்தாச்சு' : '★ Usual · வழக்கமான அளவு'}
              </p>
            </div>
            {savedToday ? (
              <span className="flex min-h-12 items-center gap-2 px-2 text-base font-semibold">
                <Check className="h-5 w-5" aria-hidden /> Saved
              </span>
            ) : (
              <button type="button" disabled={busy} onClick={() => saveDay(today, usual, true)} className={pill('filled', 'md')}>
                {saving === usual ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Check className="h-5 w-5" aria-hidden />}
                Save {litres(usual)}
              </button>
            )}
          </section>

          <section aria-labelledby="or-choose">
            <h2 id="or-choose" className="px-1 text-sm font-medium text-muted-foreground">
              Or choose · வேறு அளவு
            </h2>
            <div className="mt-2 grid grid-cols-3 gap-3" role="group" aria-label="Litres today">
              {PRESETS.map((l) => (
                <button key={l} type="button" aria-pressed={chosen(l)} disabled={busy} onClick={() => saveDay(today, l)} className={choice(chosen(l))}>
                  {litres(l)}
                </button>
              ))}
              <button type="button" aria-pressed={other} disabled={busy} onClick={() => setEditing(today)} className={choice(other)}>
                {other ? litres(entry!.litres) : 'Other'}
              </button>
              <button type="button" aria-pressed={entry?.litres === 0} disabled={busy} onClick={() => saveDay(today, 0)} className={`${choice(entry?.litres === 0)} col-span-1 text-base`}>
                No milk
              </button>
            </div>
            {entry && entry.litres > 0 && entry.litres !== usual && (
              <button type="button" onClick={() => makeUsual(entry.litres)} className="mt-2 flex min-h-12 w-full items-center justify-center rounded-full text-base font-semibold text-primary">
                Make {litres(entry.litres)} my usual
              </button>
            )}
          </section>

          <MilkWeek days={weekDays} byDay={entries} today={today} onPick={setEditing} />
          <div className="flex items-center justify-between gap-2 px-1">
            <p className="min-w-0 text-sm text-muted-foreground">Tap a day to enter or change its milk.</p>
            <Link href="/milk/month" className="flex h-12 shrink-0 items-center rounded-full px-3 text-base font-semibold text-primary">
              Full month
            </Link>
          </div>

          <ListGroup>
            <li>
              <Link href="/settings/reminders" className="flex min-h-16 items-center gap-3 px-4 py-3 active:bg-secondary">
                <IconBadge icon={Bell} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{reminder.on ? `Daily reminder · ${timeLabel(reminder.time)}` : 'Daily reminder · Off'}</span>
                  <span className="block text-sm text-muted-foreground">தினசரி நினைவூட்டல்</span>
                </span>
                <span className="text-base font-semibold text-primary">Change</span>
              </Link>
            </li>
            <li>
              <Link href="/milk/settings" className="flex min-h-16 items-center gap-3 px-4 py-3 active:bg-secondary">
                <IconBadge icon={Milk} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{settings.supplier}</span>
                  <span className="block text-sm text-muted-foreground">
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
        open={editing !== null}
        title={editing === today ? 'Litres today' : editing ? `Litres on ${dayLabel(editing)}` : ''}
        description="Type 0 for no milk."
        initial={editing ? entries.get(editing)?.litres || undefined : undefined}
        unit="L"
        quick={[0.5, 0.75, 1, 1.5]}
        allowZero
        onSave={(v) => (editing ? saveDay(editing, v) : undefined)}
        onClose={() => setEditing(null)}
      />
      <DoneScreen open={done !== null} title={done?.title ?? ''} detail={done?.detail} onClose={() => setDone(null)} />
      {bar}
    </div>
  );
}

function MilkPageWithLink() {
  // useSearchParams needs a Suspense boundary.
  return (
    <Suspense fallback={<LoadingNote label="Loading milk…" />}>
      <MilkPage />
    </Suspense>
  );
}

export default MilkPageWithLink;
