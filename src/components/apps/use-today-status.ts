'use client';

import { useEffect, useState } from 'react';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import { useInventory } from '@/firebase/firestore/use-inventory';
import { doseId, getDosesForDay, getMilkMonth, getMilkSettings, getMoneyMonth } from '@/firebase/apps/household';
import { countCustomers } from '@/firebase/kirayabook/firestore-service';
import { dayKey, monthKey, rupees, timeLabel } from '@/lib/dates';
import { RENTALS_ENABLED } from '@/lib/features';
import { litres } from '@/lib/milk';
import { todaysSlots } from '@/lib/medicine-doses';
import { logger } from '@/lib/logger';
import type { ModuleId } from '@/modules/registry';

/** One line for today on an app's launcher tile. `warn` = something still to do today. */
export type TodayStatus = { tone: 'ok' | 'warn' | 'muted'; text: string };

// Last-known status for today, kept outside React so the launcher shows it the instant you come back
// from a module instead of flashing empty ("All done") and re-fetching. Keyed by the day; a new day
// starts fresh. The effects below still refresh it quietly in the background.
let statusCache: { day: string; data: Partial<Record<ModuleId, TodayStatus>> } = { day: '', data: {} };

/**
 * Today's status for each app, for the Apps launcher. Each app loads on its own, so one slow or
 * failing source never holds up the rest; a failure just leaves that tile without a line.
 */
export function useTodayStatus(): Partial<Record<ModuleId, TodayStatus>> {
  const { user } = useAuthUser();
  const { items, loading: itemsLoading } = useInventory();
  const today = dayKey();
  const month = monthKey();
  // Start from today's cached status (instant on return); a new day starts empty.
  const [status, setStatus] = useState<Partial<Record<ModuleId, TodayStatus>>>(() =>
    statusCache.day === today ? statusCache.data : {},
  );

  const set = (id: ModuleId, s: TodayStatus) =>
    setStatus((prev) => {
      const next = { ...prev, [id]: s };
      statusCache = { day: today, data: next }; // keep the cache warm for the next visit
      return next;
    });

  useEffect(() => {
    if (!user) return;
    const uid = user.uid;
    let live = true;
    const run = (id: ModuleId, task: () => Promise<TodayStatus>) =>
      task()
        .then((s) => live && set(id, s))
        .catch((e) => logger.error(`Launcher status for ${id} failed`, e));

    run('milk', async () => {
      const [settings, entries] = await Promise.all([getMilkSettings(uid), getMilkMonth(uid, month)]);
      if (!settings) return { tone: 'muted', text: 'Not set up yet' };
      const e = entries.find((x) => x.date === today);
      if (!e) return { tone: 'warn', text: 'Not entered today' };
      return { tone: 'ok', text: e.litres > 0 ? `✓ ${litres(e.litres)} today` : '✓ No milk today' };
    });

    run('money', async () => {
      const spent = (await getMoneyMonth(uid, month)).filter((e) => e.type === 'expense' && e.date === today).reduce((s, e) => s + e.amount, 0);
      return { tone: 'muted', text: spent > 0 ? `${rupees(spent)} spent today` : 'Nothing spent today' };
    });

    if (!RENTALS_ENABLED) {
      run('ledger', async () => {
        const n = await countCustomers();
        return { tone: 'muted', text: n === 1 ? '1 customer' : `${n} customers` };
      });
    }

    return () => {
      live = false;
    };
  }, [user, today, month]);

  // Medicines and Personal both come from the stock list.
  useEffect(() => {
    if (!user || itemsLoading) return;
    let live = true;

    const low = items.filter((i) => i.category !== 'Medicine' && i.lowStockThreshold != null && i.quantity <= i.lowStockThreshold).length;
    set('personal', low > 0 ? { tone: 'warn', text: low === 1 ? '1 item low' : `${low} items low` } : { tone: 'ok', text: '✓ Stock is fine' });

    const slots = todaysSlots(items);
    if (slots.length === 0) {
      set('medicines', { tone: 'muted', text: 'No medicines yet' });
    } else {
      getDosesForDay(user.uid, today)
        .then((doses) => {
          if (!live) return;
          const taken = new Set(doses.map((d) => d.id));
          const left = slots.filter((s) => !taken.has(doseId(today, s.item.id, s.slot)));
          const next = left.find((s) => s.time);
          set(
            'medicines',
            left.length === 0
              ? { tone: 'ok', text: '✓ All taken today' }
              : { tone: 'warn', text: `${left.length} left${next?.time ? ` · ${timeLabel(next.time)}` : ''}` }
          );
        })
        .catch((e) => logger.error('Launcher status for medicines failed', e));
    }
    return () => {
      live = false;
    };
  }, [user, items, itemsLoading, today]);

  return status;
}
