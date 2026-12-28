'use client';

/**
 * A little milk bottle that fills to the day's amount. When the amount changes, the milk pours up or
 * down to the new level (`.milk-fill` transition in globals.css; still, no pour, under reduced motion).
 * A full bottle is `MAX` litres, so the common amounts read as part-full. Decorative (aria-hidden); the
 * litres are also shown as text beside it.
 */
const MAX = 2; // litres that fills the bottle to the top
const TOP = 22; // milk surface y when full (just under the neck), in viewBox units
const BOTTOM = 96; // milk surface y when empty
const BOTTLE =
  'M23 8 h14 v7 c0 2 1 3 3 4 c5 3 7 6 7 11 v56 c0 4 -3 8 -8 8 H21 c-5 0 -8 -4 -8 -8 V30 c0 -5 2 -8 7 -11 c2 -1 3 -2 3 -4 Z';

export function MilkBottle({ litres }: { litres: number }) {
  const frac = Math.max(0, Math.min(1, litres / MAX));
  const ty = (1 - frac) * (BOTTOM - TOP); // how far down the milk sits (0 = full)
  return (
    <svg viewBox="0 0 60 100" className="h-20 w-14 shrink-0" aria-hidden>
      <defs>
        <clipPath id="milk-clip">
          <path d={BOTTLE} />
        </clipPath>
        <linearGradient id="milk-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#f4ecd6" />
        </linearGradient>
      </defs>
      {/* the glass */}
      <path d={BOTTLE} fill="hsl(var(--card))" stroke="hsl(var(--primary) / 0.45)" strokeWidth="1.6" />
      {/* the milk, clipped to the glass; a wavy top so it looks poured */}
      <g clipPath="url(#milk-clip)">
        <g className="milk-fill" style={{ transform: `translateY(${ty}px)` }}>
          <path d={`M8 ${TOP} q7 -5 14 0 t14 0 t14 0 t14 0 L72 ${BOTTOM + 4} L8 ${BOTTOM + 4} Z`} fill="url(#milk-grad)" />
          <ellipse cx="22" cy={TOP + 2} rx="9" ry="2.5" fill="#ffffff" opacity="0.6" />
        </g>
      </g>
      {/* the cap */}
      <rect x="22" y="3" width="16" height="6" rx="2" fill="hsl(var(--primary))" />
    </svg>
  );
}
