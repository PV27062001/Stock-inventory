'use client';

import { useEffect, useMemo, useState, useCallback } from 'react';
import { Check, RefreshCw } from 'lucide-react';
import { BiLabel, pill } from '@/components/apps/shared';
import { DataLoader } from '@/components/app/brand-loader';
import { PriceChart, type PricePoint } from '@/components/app/price-chart';
import { apiFetch } from '@/lib/access';

type Rates = {
  currency: string;
  city?: string;
  updatedAt: string;
  goldPerGram: { '24': number; '22': number; '18': number };
  silverPerGram: number;
  /** Last ~10 days per gram, oldest first (empty when the spot fallback was used). */
  history?: { date: string; gold24: number; gold22: number; silver: number }[];
  source: string;
};

const WEIGHTS = [1, 8, 10, 50, 100];
const PURITIES = ['22', '24', '18'] as const;
type Purity = (typeof PURITIES)[number];

const inr = (n: number) =>
  '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 0 });

// Module-level cache so the price persists across navigation (no reload flash).
let ratesCache: { data: Rates; ts: number } | null = null;
const CACHE_MS = 5 * 60 * 1000;

const seg = (on: boolean) =>
  `flex h-12 flex-1 items-center justify-center gap-1.5 text-base font-semibold transition-colors ${
    on ? 'bg-tint text-tint-foreground' : 'bg-transparent text-foreground'
  }`;

const label = 'text-sm font-medium text-muted-foreground';

export function GoldSilverRates() {
  const [rates, setRates] = useState<Rates | null>(ratesCache?.data ?? null);
  const [loading, setLoading] = useState(!ratesCache);
  const [error, setError] = useState(false);
  const [metal, setMetal] = useState<'gold' | 'silver'>('gold');
  const [purity, setPurity] = useState<Purity>('22');

  const load = useCallback(async (force = false) => {
    // Serve fresh cache instantly; only hit the network when stale or forced.
    if (!force && ratesCache && Date.now() - ratesCache.ts < CACHE_MS) {
      setRates(ratesCache.data);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(false);
    try {
      const res = await apiFetch('/api/metal-rates');
      if (!res.ok) throw new Error();
      const data = await res.json();
      ratesCache = { data, ts: Date.now() };
      setRates(data);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const perGram =
    metal === 'gold' && rates ? rates.goldPerGram[purity] : rates?.silverPerGram ?? 0;

  const points = useMemo<PricePoint[]>(
    () =>
      (rates?.history ?? [])
        .map((d) => ({
          date: d.date,
          value: metal === 'silver' ? d.silver : purity === '24' ? d.gold24 : purity === '22' ? d.gold22 : d.gold24 * (18 / 24),
        }))
        .filter((p) => p.value > 0),
    [rates, metal, purity],
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <div className="flex flex-1 divide-x divide-border overflow-hidden rounded-full border border-border">
        {(['gold', 'silver'] as const).map((m) => (
          <button key={m} onClick={() => setMetal(m)} className={`${seg(metal === m)} h-14 min-w-0 flex-col gap-0 leading-tight`} aria-pressed={metal === m}>
            {/* English with the Tamil under it, so both fit even at 320px. */}
            <span className="flex items-center gap-1">
              {metal === m && <Check className="h-4 w-4 shrink-0" aria-hidden />}
              {m === 'gold' ? 'Gold' : 'Silver'}
            </span>
            <span className="text-xs font-medium opacity-80">{m === 'gold' ? 'தங்கம்' : 'வெள்ளி'}</span>
          </button>
        ))}
        </div>
        <button
          onClick={() => load(true)}
          aria-label="Refresh rates"
          disabled={loading}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-card text-foreground transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {loading ? (
        <DataLoader label="Loading live rates…" />
      ) : error ? (
        <div className="rounded-3xl bg-card py-10 text-center">
          <p className="font-medium text-destructive">Could not load live rates. · விலை கிடைக்கவில்லை</p>
          <button onClick={() => load(true)} className={`mt-3 ${pill('tonal')}`}>
            <BiLabel en="Try again" ta="மீண்டும் முயற்சி" />
          </button>
        </div>
      ) : (
        <>
          {metal === 'gold' && (
            <div className="flex divide-x divide-border overflow-hidden rounded-full border border-border">
              {PURITIES.map((p) => (
                <button key={p} onClick={() => setPurity(p)} className={seg(purity === p)} aria-pressed={purity === p}>
                  {purity === p && <Check className="h-[18px] w-[18px]" aria-hidden />}
                  {p}K
                </button>
              ))}
            </div>
          )}

          <section className="rounded-3xl bg-card p-5">
            <p className="text-sm font-medium text-muted-foreground">
              {metal === 'gold' ? `Gold ${purity}K` : 'Silver'} · per gram
            </p>
            <p className="mt-1 text-[2.5rem] font-semibold leading-tight tracking-tight tabular-nums">{inr(perGram)}</p>
            <p className="mt-1 text-base text-muted-foreground">{rates?.city || 'Coimbatore'} rate today</p>
          </section>

          <PriceChart points={points} unit={metal === 'gold' ? `Gold ${purity}K per gram` : 'Silver per gram'} />

          <div className="space-y-2">
            <h2 className={`${label} px-1`}>By weight · எடை</h2>
            <div className="divide-y divide-border overflow-hidden rounded-3xl bg-card">
              {WEIGHTS.map((w) => (
                <div key={w} className="flex min-h-16 items-center justify-between px-4 py-3">
                  <span className="text-base text-foreground">{w} gram</span>
                  <span className="text-base font-semibold tabular-nums">{inr(perGram * w)}</span>
                </div>
              ))}
            </div>
          </div>

          <p className="px-1 text-xs text-muted-foreground">
            Updated: {rates ? new Date(rates.updatedAt).toLocaleString('en-IN') : '—'}
          </p>
          <p className="px-1 text-xs text-muted-foreground">
            {rates?.source ? `Source: ${rates.source}. ` : ''}Price excludes making charges & GST — confirm
            the final amount with your jeweller.
          </p>
        </>
      )}
    </div>
  );
}
