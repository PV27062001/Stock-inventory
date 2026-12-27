'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { withAuth } from '@/components/Auth/with-auth';
import { BiLabel, BottomSheet, ErrorNote, LoadingNote, useUndo } from '@/components/apps/shared';
import { Capsule, capsuleIndex } from '@/components/medicines/parts';
import { useInventory } from '@/firebase/firestore/use-inventory';
import { perDay } from '@/lib/medicine-doses';
import { TOD, doseAmountOf, foodText, tabletWord, timesOfDayOf } from '@/lib/medicine-times';
import { logger } from '@/lib/logger';
import type { InventoryItem } from '@/types';

const BUY_SOON_DAYS = 7;
const PACKS = [10, 15, 30, 60];

/** My medicines: when, how much, tablets left and how long they last; Bought more; tap to change. */
function MyMedicines() {
  const { items, loading, updateItem } = useInventory();
  const medicines = useMemo(
    () => items.filter((i) => i.category === 'Medicine').sort((a, b) => a.name.localeCompare(b.name)),
    [items]
  );
  const [buying, setBuying] = useState<InventoryItem | null>(null);
  const [error, setError] = useState('');
  const { show, bar } = useUndo();
  const ref = useRef(medicines);
  ref.current = medicines;

  const addTablets = async (m: InventoryItem, n: number) => {
    setBuying(null);
    try {
      const now = ref.current.find((x) => x.id === m.id) ?? m;
      await updateItem(m.id, { quantity: (now.quantity ?? 0) + n });
      show(`${m.name} · +${n} tablets`, async () => {
        const later = ref.current.find((x) => x.id === m.id) ?? m;
        await updateItem(m.id, { quantity: Math.max(0, (later.quantity ?? 0) - n) });
      }, 'சேர்த்தாச்சு');
    } catch (e) {
      logger.error('Adding tablets failed', e);
      setError('That was not saved. Check the internet connection and try again.');
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PageHeader title="My medicines" subtitle="என் மருந்துகள் · tap one to change it" backHref="/medicines" />
      {loading ? (
        <LoadingNote label="Loading medicines…" />
      ) : (
        <main className="mx-auto max-w-md space-y-3.5 px-4 pb-8 pt-2">
          {error && <ErrorNote message={error} />}
          {medicines.map((m) => {
            const tods = timesOfDayOf(m);
            const days = Math.floor((m.quantity ?? 0) / perDay(m));
            const low = tods.length > 0 && days <= BUY_SOON_DAYS;
            return (
              <section key={m.id} className="med-card space-y-3 p-4">
                <Link href={`/medicines/add?id=${m.id}`} className="flex items-center gap-3.5">
                  <Capsule index={capsuleIndex(m.id)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-lg font-semibold">{m.name}</span>
                    <span className="block truncate text-sm text-muted-foreground">
                      {tods.length
                        ? [tods.map((k) => TOD[k].en).join(' & '), tabletWord(doseAmountOf(m)), foodText(m.withFood)].filter(Boolean).join(' · ')
                        : 'Choose when to take it'}
                    </span>
                  </span>
                  <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden />
                </Link>
                <div className="med-bar h-1.5 overflow-hidden rounded-full bg-border">
                  <i style={{ width: `${Math.min(100, (days / 30) * 100)}%` }} className={low ? 'bg-warn' : 'bg-ok'} />
                </div>
                <div className="flex justify-between text-sm font-medium text-muted-foreground">
                  <span>{m.quantity ?? 0} tablets</span>
                  {tods.length > 0 && <span className={low ? 'text-warn' : ''}>{low ? 'Buy soon · ' : ''}lasts {days} day{days === 1 ? '' : 's'}</span>}
                </div>
                <button type="button" onClick={() => setBuying(m)} className="med-card flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-base font-semibold active:scale-[0.98]">
                  <Plus className="h-5 w-5" aria-hidden /> <BiLabel en="Bought more" ta="வாங்கினேன்" />
                </button>
              </section>
            );
          })}
          <Link href="/medicines/add" className="med-pri flex h-16 w-full items-center justify-center gap-2 rounded-[1.25rem] text-lg font-semibold active:scale-[0.98]">
            <Plus className="h-6 w-6" aria-hidden /> <BiLabel en="Add medicine" ta="சேர்" />
          </Link>
        </main>
      )}

      <BottomSheet open={!!buying} title="How many did you buy?" description={buying ? `${buying.name} · எத்தனை வாங்கினீர்கள்?` : undefined} onClose={() => setBuying(null)}>
        <div className="grid grid-cols-2 gap-2.5 pt-2">
          {PACKS.map((n) => (
            <button key={n} type="button" onClick={() => buying && addTablets(buying, n)} className="med-card h-20 text-2xl font-bold active:scale-[0.97]">
              +{n}
            </button>
          ))}
        </div>
      </BottomSheet>
      {bar}
    </div>
  );
}

export default withAuth(MyMedicines);
