'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Bell, Box, Check, ChevronRight, Loader2, Pill, Search, Trash2, UtensilsCrossed, type LucideIcon } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { withAuth } from '@/components/Auth/with-auth';
import { BiLabel, ErrorNote, Keypad, LoadingNote } from '@/components/apps/shared';
import { Capsule, TOD_ICON, capsuleIndex } from '@/components/medicines/parts';
import { useInventory } from '@/firebase/firestore/use-inventory';
import { searchMedicines, type MedicineEntry } from '@/lib/medicine-search';
import {
  TIMES_OF_DAY, TOD, amountText, clockLabel, clocksFrom, doseAmountOf, scheduleFields, tabletWord, timesOfDayOf, type TimeOfDay,
} from '@/lib/medicine-times';
import { backTo } from '@/lib/nav-stack';
import { logger } from '@/lib/logger';

type Step = 'name' | 'when' | 'amount' | 'stock' | 'check';
const ORDER: Step[] = ['name', 'when', 'amount', 'stock', 'check'];
type Draft = { name: string; tods: TimeOfDay[]; amount: number; food: 'before' | 'after'; stock: string };

const tile = 'med-card med-tile relative flex flex-col text-left';
const nextBtn = 'med-pri flex h-16 flex-1 items-center justify-center gap-2 rounded-[1.25rem] text-lg font-semibold active:scale-[0.98] disabled:opacity-40';
const softBtn = 'med-card flex h-16 items-center justify-center gap-2 rounded-[1.25rem] px-6 text-lg font-semibold active:scale-[0.98]';

/** A drawn tablet: half, one or two. */
function Tablets({ n }: { n: number }) {
  const one = (w: number) => (
    <svg width={w} height="30" viewBox="0 0 44 30" aria-hidden>
      <rect x="2" y="6" width="40" height="18" rx="9" className="fill-card stroke-primary" strokeWidth="2" />
      <path d="M13 6h9v18h-9a9 9 0 0 1 0-18z" className="fill-primary" />
    </svg>
  );
  if (n === 0.5)
    return (
      <svg width="44" height="30" viewBox="0 0 44 30" aria-hidden>
        <path d="M22 6h-9a9 9 0 0 0 0 18h9z" className="fill-primary" />
      </svg>
    );
  return <span className="flex gap-1">{Array.from({ length: n }, (_, i) => <span key={i}>{one(n === 2 ? 30 : 44)}</span>)}</span>;
}

function AddMedicine() {
  const router = useRouter();
  const params = useSearchParams();
  const editId = params?.get('id') ?? null;
  const { items, loading, addItem, updateItem, deleteItem } = useInventory();
  const medicines = useMemo(() => items.filter((i) => i.category === 'Medicine'), [items]);
  const editing = editId ? medicines.find((m) => m.id === editId) ?? null : null;
  const clocks = useMemo(() => clocksFrom(medicines), [medicines]);

  const [draft, setDraft] = useState<Draft>({ name: '', tods: ['m'], amount: 1, food: 'after', stock: '' });
  const [step, setStep] = useState<Step>(editId ? 'check' : 'name');
  const [dir, setDir] = useState<'next' | 'back'>('next');
  const [suggest, setSuggest] = useState<MedicineEntry[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirmStop, setConfirmStop] = useState(false);
  const loaded = useRef(false);

  // Editing: fill the draft once from the saved medicine (and jump to ?step= when asked).
  useEffect(() => {
    if (loaded.current || !editing) return;
    loaded.current = true;
    setDraft({
      name: editing.name,
      tods: timesOfDayOf(editing).length ? timesOfDayOf(editing) : ['m'],
      amount: doseAmountOf(editing),
      food: editing.withFood ?? 'after',
      stock: editing.quantity ? String(editing.quantity) : '',
    });
    const s = params?.get('step') as Step | null;
    if (s && ORDER.includes(s)) setStep(s);
  }, [editing, params]);

  useEffect(() => {
    if (step !== 'name' || draft.name.trim().length < 2) {
      setSuggest([]);
      return;
    }
    let stale = false;
    searchMedicines(draft.name.trim(), 5).then((r) => !stale && setSuggest(r)).catch(() => {});
    return () => {
      stale = true;
    };
  }, [draft.name, step]);

  const go = (s: Step, d: 'next' | 'back' = 'next') => {
    setDir(d);
    setStep(s);
  };
  // In edit mode every step returns to the check screen.
  const forward = () => go(editId ? 'check' : ORDER[ORDER.indexOf(step) + 1]);
  const backward = () => (editId ? go('check', 'back') : step === 'name' ? backTo(router, '/medicines') : go(ORDER[ORDER.indexOf(step) - 1], 'back'));
  const set = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));
  const toggleTod = (k: TimeOfDay) => set({ tods: draft.tods.includes(k) ? draft.tods.filter((x) => x !== k) : TIMES_OF_DAY.filter((x) => x === k || draft.tods.includes(x)) });

  const perDay = draft.tods.length * draft.amount;
  const stock = Number(draft.stock) || 0;

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setError('');
    const fields = {
      name: draft.name.trim(),
      ...scheduleFields(draft.tods, clocks),
      doseAmount: draft.amount,
      withFood: draft.food,
      quantity: stock,
    };
    try {
      if (editing) await updateItem(editing.id, fields);
      else await addItem({ ...fields, category: 'Medicine' });
      backTo(router, editing ? '/medicines/list' : '/medicines');
    } catch (e) {
      logger.error('Saving medicine failed', e);
      setError('The medicine was not saved. Check the internet connection and tap Save again.');
      setSaving(false);
    }
  };

  const stop = async () => {
    if (!editing || saving) return;
    // Two taps, so a medicine is never removed by accident.
    if (!confirmStop) {
      setConfirmStop(true);
      setTimeout(() => setConfirmStop(false), 4000);
      return;
    }
    setSaving(true);
    try {
      await deleteItem(editing.id);
      backTo(router, '/medicines/list');
    } catch (e) {
      logger.error('Deleting medicine failed', e);
      setError('The medicine was not removed. Check the internet connection and try again.');
      setSaving(false);
    }
  };

  if (loading) return <LoadingNote label="Loading…" />;

  const n = ORDER.indexOf(step) + 1;
  const head = (en: string, ta: string, sub?: string) => (
    <div className="px-1 pb-1 pt-2">
      {!editId && step !== 'check' && <p className="text-sm font-semibold text-muted-foreground">Step {n} of 4</p>}
      <h2 className="mt-1 text-[1.75rem] font-bold leading-tight tracking-tight">{en}</h2>
      <p className="mt-1 text-base text-muted-foreground">{ta}</p>
      {sub && <p className="text-sm text-muted-foreground">{sub}</p>}
    </div>
  );
  const line = (icon: LucideIcon, label: string, value: string, to: Step) => {
    const Icon = icon;
    return (
      <li>
        <button type="button" onClick={() => go(to)} className="flex min-h-[4.5rem] w-full items-center gap-3.5 px-4 py-3 text-left">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-background text-muted-foreground">
            <Icon className="h-6 w-6" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-medium text-muted-foreground">{label}</span>
            <span className="block text-[17px] font-semibold">{value}</span>
          </span>
          <span className="text-base font-semibold text-primary">Change</span>
        </button>
      </li>
    );
  };

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <PageHeader title={editing ? editing.name : 'Add medicine'} subtitle={editing ? 'Change · மாற்று' : 'மருந்து சேர்'} backHref={editing ? '/medicines/list' : '/medicines'} />
      {!editId && step !== 'check' && (
        <div className="med-progress mx-5 h-1 overflow-hidden rounded-full bg-border">
          <i style={{ width: `${n * 25}%` }} />
        </div>
      )}

      <main key={step} className={`mx-auto w-full max-w-md flex-1 space-y-3.5 px-4 pb-6 pt-2 ${dir === 'next' ? 'med-step-next' : 'med-step-back'}`}>
        {error && <ErrorNote message={error} />}

        {step === 'name' && (
          <>
            {head("What's the medicine?", 'மருந்தின் பெயர்', 'Type 2 or 3 letters and pick it from the list.')}
            <label className="med-card flex h-16 items-center gap-3 px-4 ring-2 ring-primary">
              <Search className="h-6 w-6 text-muted-foreground" aria-hidden />
              <input
                autoFocus
                value={draft.name}
                onChange={(e) => set({ name: e.target.value })}
                placeholder="e.g. Metformin"
                className="h-full min-w-0 flex-1 bg-transparent text-xl font-medium outline-none placeholder:text-muted-foreground/60"
                aria-label="Medicine name"
              />
            </label>
            {suggest.length > 0 && (
              <ul className="med-card divide-y divide-border overflow-hidden">
                {suggest.map((m) => (
                  <li key={m.name}>
                    <button type="button" onClick={() => { set({ name: m.name }); forward(); }} className="flex min-h-[4.25rem] w-full items-center gap-3.5 px-4 py-2.5 text-left">
                      <Capsule index={capsuleIndex(m.name)} size={44} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[17px] font-semibold">{m.name}</span>
                        {m.composition && <span className="block truncate text-sm text-muted-foreground">{m.composition}</span>}
                      </span>
                      <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {step === 'when' && (
          <>
            {head('When do you take it?', 'எப்போது? ஒன்றுக்கு மேல் தொடலாம்')}
            <div className="grid grid-cols-2 gap-2.5">
              {TIMES_OF_DAY.map((k) => {
                const on = draft.tods.includes(k);
                const Icon = TOD_ICON[k];
                return (
                  <button key={k} type="button" onClick={() => toggleTod(k)} aria-pressed={on} className={`${tile} min-h-[8rem] p-4`}>
                    <span
                      data-tick
                      className={`absolute right-3.5 top-3.5 flex h-7 w-7 items-center justify-center rounded-full ${on ? 'bg-primary text-primary-foreground' : 'text-transparent ring-2 ring-inset ring-border'}`}
                    >
                      <Check className="h-4 w-4" strokeWidth={3} aria-hidden />
                    </span>
                    <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${on ? 'bg-tint text-tint-foreground' : 'bg-background text-muted-foreground'}`}>
                      <Icon className="h-6 w-6" aria-hidden />
                    </span>
                    <span className="mt-2.5 text-lg font-semibold">{TOD[k].en}</span>
                    <span className="text-sm text-muted-foreground">{TOD[k].ta}</span>
                    <span className="mt-auto pt-1 text-sm font-medium text-muted-foreground">{clockLabel(clocks[k])}</span>
                  </button>
                );
              })}
            </div>
            <p className="px-1.5 pt-2 text-base font-semibold">With food <span className="text-sm font-medium text-muted-foreground">சாப்பாடு</span></p>
            <div className="grid grid-cols-2 gap-1 rounded-2xl bg-border/60 p-1">
              {(['before', 'after'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => set({ food: f })}
                  aria-pressed={draft.food === f}
                  className={`flex h-14 flex-col items-center justify-center rounded-xl text-base font-semibold transition-all ${draft.food === f ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'}`}
                >
                  {f === 'before' ? 'Before food' : 'After food'}
                  <span className="text-xs font-medium">{f === 'before' ? 'முன்' : 'பின்'}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {step === 'amount' && (
          <>
            {head('How many each time?', 'ஒவ்வொரு முறையும் எத்தனை?')}
            <div className="grid grid-cols-3 gap-2.5">
              {[0.5, 1, 2].map((a) => (
                <button key={a} type="button" onClick={() => set({ amount: a })} aria-pressed={draft.amount === a} className={`${tile} h-40 items-center justify-center gap-2.5`}>
                  <Tablets n={a} />
                  <span className={`text-3xl font-bold ${draft.amount === a ? 'text-primary' : ''}`}>{amountText(a)}</span>
                  <span className="text-sm text-muted-foreground">{a === 0.5 ? 'half · பாதி' : a === 1 ? 'one · ஒன்று' : 'two · இரண்டு'}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {step === 'stock' && (
          <>
            {head('How many tablets do you have?', 'இப்போது எத்தனை இருக்கு?')}
            <Keypad value={draft.stock} onChange={(v) => set({ stock: v })} unit="tablets" quick={[10, 15, 30, 60]} decimal={false} />
          </>
        )}

        {step === 'check' && (
          <>
            {!editId && head('All set?', 'சரியா? எதையும் தொட்டு மாற்றலாம்')}
            <section className="med-card flex items-center gap-3.5 p-4">
              <Capsule index={capsuleIndex(editing?.id ?? draft.name)} size={56} />
              <div className="min-w-0">
                <p className="truncate text-[22px] font-bold tracking-tight">{draft.name}</p>
                <p className="text-base text-muted-foreground">
                  {draft.tods.map((k) => TOD[k].en).join(' & ')} · {tabletWord(draft.amount)}
                </p>
              </div>
            </section>
            <ul className="med-card divide-y divide-border overflow-hidden">
              {line(TOD_ICON[draft.tods[0] ?? 'm'], 'When · எப்போது', draft.tods.map((k) => `${TOD[k].en} ${clockLabel(clocks[k])}`).join(', '), 'when')}
              {line(UtensilsCrossed, 'With food · சாப்பாடு', draft.food === 'before' ? 'Before food' : 'After food', 'when')}
              {line(Pill, 'Each time · ஒவ்வொரு முறையும்', tabletWord(draft.amount), 'amount')}
              {line(Box, 'At home · இருப்பு', stock ? `${stock} tablets · lasts ${Math.floor(stock / perDay)} days` : 'Not counted', 'stock')}
              {line(Search, 'Name · பெயர்', draft.name, 'name')}
            </ul>
            <section className="med-card flex items-center gap-3.5 p-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-tint text-tint-foreground">
                <Bell className="h-6 w-6" aria-hidden />
              </span>
              <p className="text-base">
                The phone will remind at {draft.tods.map((k) => clockLabel(clocks[k])).join(' and ')}
                <span className="block text-sm text-muted-foreground">நினைவூட்டல் தானாக வரும்</span>
              </p>
            </section>
            {editing && (
              <button type="button" onClick={stop} disabled={saving} className={`flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-base font-semibold text-destructive transition-colors ${confirmStop ? 'bg-destructive/10' : ''}`}>
                <Trash2 className="h-5 w-5" aria-hidden /> <BiLabel en={confirmStop ? 'Tap again to stop it' : 'Stop this medicine'} ta={confirmStop ? 'மீண்டும் தொடவும்' : 'நிறுத்து'} />
              </button>
            )}
          </>
        )}
      </main>

      <div className="sticky bottom-0 mx-auto flex w-full max-w-md gap-2.5 bg-gradient-to-t from-background via-background to-background/0 px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-3">
        {step !== 'check' && step !== 'name' && (
          <button type="button" onClick={backward} className={softBtn}>
            Back
          </button>
        )}
        {step === 'check' ? (
          <button type="button" onClick={save} disabled={saving || !draft.name.trim() || !draft.tods.length} className={nextBtn}>
            {saving ? <Loader2 className="h-6 w-6 animate-spin" aria-hidden /> : <Check className="h-6 w-6" aria-hidden />}
            <BiLabel en={editing ? 'Save changes' : 'Save medicine'} ta="சேமி" />
          </button>
        ) : (
          <button
            type="button"
            onClick={forward}
            disabled={(step === 'name' && draft.name.trim().length < 2) || (step === 'when' && !draft.tods.length)}
            className={nextBtn}
          >
            <BiLabel en={editId ? 'Done' : step === 'stock' && !draft.stock ? 'Skip' : 'Next'} ta={editId ? 'சரி' : 'அடுத்து'} />
          </button>
        )}
      </div>
    </div>
  );
}

function AddMedicinePage() {
  return (
    <Suspense fallback={<LoadingNote label="Loading…" />}>
      <AddMedicine />
    </Suspense>
  );
}

export default withAuth(AddMedicinePage);
