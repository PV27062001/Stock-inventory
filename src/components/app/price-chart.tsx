'use client';

import { useEffect, useRef, useState } from 'react';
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
 * fill. Drag a finger across it (or arrow keys) and a crosshair glides along the line, reading out
 * that day's date, price and change above the chart — smooth, like a trading chart. The same numbers
 * are listed under "Show as a list".
 */
export function PriceChart({ points, unit = 'per gram' }: { points: PricePoint[]; unit?: string }) {
  const [sel, setSel] = useState(points.length - 1);
  const ref = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  useEffect(() => setSel(points.length - 1), [points]);
  if (points.length < 2) return null;

  const n = points.length;
  const values = points.map((p) => p.value);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const x = (i: number) => (i / (n - 1)) * W;
  const y = (v: number) => PAD_Y + (1 - (v - lo) / span) * (H - PAD_Y * 2);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');

  const cur = points[Math.min(sel, n - 1)];
  const prev = sel > 0 ? points[sel - 1] : null;
  const diff = prev ? cur.value - prev.value : 0;
  const leftPct = (sel / (n - 1)) * 100;
  const topPct = (y(cur.value) / H) * 100;

  const pickFromX = (clientX: number) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const t = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    setSel(Math.round(t * (n - 1)));
  };

  return (
    <section className="rounded-3xl bg-card p-5">
      <h2 className="text-base font-semibold">Last {n} days · கடந்த நாட்கள்</h2>

      {/* Readout for the day the crosshair is on. */}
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
        <div
          ref={ref}
          role="slider"
          tabIndex={0}
          aria-label="Price by day — drag or use arrow keys"
          aria-valuemin={0}
          aria-valuemax={n - 1}
          aria-valuenow={sel}
          aria-valuetext={`${dayLabel(cur.date)}: ${inr(cur.value)}`}
          className="relative min-w-0 flex-1 cursor-crosshair touch-none select-none outline-none"
          onPointerDown={(e) => {
            dragging.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            pickFromX(e.clientX);
          }}
          onPointerMove={(e) => dragging.current && pickFromX(e.clientX)}
          onPointerUp={() => (dragging.current = false)}
          onPointerCancel={() => (dragging.current = false)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') { setSel((s) => Math.max(0, s - 1)); e.preventDefault(); }
            if (e.key === 'ArrowRight') { setSel((s) => Math.min(n - 1, s + 1)); e.preventDefault(); }
          }}
        >
          <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full overflow-visible text-primary" aria-hidden>
            <line x1="0" x2={W} y1={y(hi)} y2={y(hi)} className="stroke-border" strokeWidth="1" />
            <line x1="0" x2={W} y1={y(lo)} y2={y(lo)} className="stroke-border" strokeWidth="1" />
            <path d={`${line} L${W},${H} L0,${H} Z`} fill="currentColor" opacity="0.1" />
            <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {/* Crosshair + active dot: HTML, so they glide smoothly as the finger drags (.pc-glide). */}
          <div className="pc-glide pointer-events-none absolute inset-y-0 w-px bg-muted-foreground/40" style={{ left: `${leftPct}%` }} aria-hidden />
          <div
            className="pc-glide pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-primary shadow-sm"
            style={{ left: `${leftPct}%`, top: `${topPct}%` }}
            aria-hidden
          />
        </div>
        <div className="flex w-16 shrink-0 flex-col justify-between py-1 text-right text-xs font-medium text-muted-foreground tabular-nums">
          <span>{inr(hi)}</span>
          <span>{inr(lo)}</span>
        </div>
      </div>
      <div className="mt-1 flex justify-between pr-[4.5rem] text-xs font-medium text-muted-foreground">
        <span>{dayLabel(points[0].date)}</span>
        <span>{dayLabel(points[n - 1].date)}</span>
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
