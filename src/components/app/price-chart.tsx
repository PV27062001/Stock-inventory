'use client';

import { useEffect, useState } from 'react';
import { BiLabel } from '@/components/apps/shared';

export type PricePoint = { date: string; value: number };

const W = 320;
const H = 140;
const PAD_Y = 14;

const inr = (n: number) => '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 0 });
// "2026-12-27" -> "27 Dec", read as a calendar date (no time zone shift).
const dayLabel = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

/**
 * One price over the last days (SPEC 04 "Price chart"): a 2px line in the app colour with a faint
 * fill, a dot per day, the high and low as text, and the first and last date. Tap anywhere on a
 * day's column (the whole column is the target) to read its date and price above the chart; it
 * starts on the latest day. The same numbers are listed under "Show as a list".
 */
export function PriceChart({ points, unit = 'per gram' }: { points: PricePoint[]; unit?: string }) {
  const [sel, setSel] = useState(points.length - 1);
  useEffect(() => setSel(points.length - 1), [points]);
  if (points.length < 2) return null;

  const values = points.map((p) => p.value);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const x = (i: number) => (i / (points.length - 1)) * W;
  const y = (v: number) => PAD_Y + (1 - (v - lo) / span) * (H - PAD_Y * 2);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const cur = points[Math.min(sel, points.length - 1)];
  const prev = sel > 0 ? points[sel - 1] : null;
  const diff = prev ? cur.value - prev.value : 0;

  return (
    <section className="rounded-3xl bg-card p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">Last {points.length} days · கடந்த நாட்கள்</h2>
      </div>

      {/* Readout for the tapped day: date, price, change from the day before (plain text, not good/bad colours). */}
      <p className="mt-2 text-sm font-medium text-muted-foreground" aria-live="polite">
        {dayLabel(cur.date)} · {unit}
      </p>
      <p className="text-2xl font-semibold tabular-nums tracking-tight">
        {inr(cur.value)}
        {prev && (
          <span className="ml-2 text-base font-medium text-muted-foreground">
            {diff === 0 ? 'no change' : `${diff > 0 ? '▲' : '▼'} ${inr(Math.abs(diff))}`}
          </span>
        )}
      </p>

      <div className="mt-3 flex gap-2">
        <div className="relative min-w-0 flex-1">
          <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full overflow-visible text-primary" aria-hidden>
            <line x1="0" x2={W} y1={y(hi)} y2={y(hi)} className="stroke-border" strokeWidth="1" />
            <line x1="0" x2={W} y1={y(lo)} y2={y(lo)} className="stroke-border" strokeWidth="1" />
            <line x1={x(sel)} x2={x(sel)} y1="0" y2={H} className="stroke-muted-foreground/40" strokeWidth="1" strokeDasharray="3 3" />
            <path d={`${line} L${W},${H} L0,${H} Z`} fill="currentColor" opacity="0.1" />
            <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            {points.map((p, i) => (
              <circle
                key={p.date}
                cx={x(i)}
                cy={y(p.value)}
                r={i === sel ? 6 : 4}
                fill="currentColor"
                className="stroke-card"
                strokeWidth="2"
              />
            ))}
          </svg>
          {/* Hit targets: one full-height column per day, far bigger than the dot. */}
          <div className="absolute inset-0 flex">
            {points.map((p, i) => (
              <button
                key={p.date}
                type="button"
                onClick={() => setSel(i)}
                aria-label={`${dayLabel(p.date)}: ${inr(p.value)}`}
                aria-pressed={i === sel}
                className="h-full min-h-11 flex-1"
              />
            ))}
          </div>
        </div>
        <div className="flex w-16 shrink-0 flex-col justify-between py-1 text-right text-xs font-medium text-muted-foreground tabular-nums">
          <span>{inr(hi)}</span>
          <span>{inr(lo)}</span>
        </div>
      </div>
      <div className="mt-1 flex justify-between pr-[4.5rem] text-xs font-medium text-muted-foreground">
        <span>{dayLabel(points[0].date)}</span>
        <span>{dayLabel(points[points.length - 1].date)}</span>
      </div>

      <details className="mt-3">
        <summary className="flex min-h-12 cursor-pointer list-none items-center text-base font-semibold text-primary">
          <BiLabel en="Show as a list" ta="பட்டியல்" align="start" />
        </summary>
        <ul className="divide-y divide-border overflow-hidden rounded-2xl bg-background">
          {[...points].reverse().map((p) => (
            <li key={p.date} className="flex min-h-12 items-center justify-between px-4 text-base">
              <span>{dayLabel(p.date)}</span>
              <span className="font-semibold tabular-nums">{inr(p.value)}</span>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
