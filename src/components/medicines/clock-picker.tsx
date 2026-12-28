'use client';

import { useState } from 'react';

/**
 * A tap-friendly analog clock time picker (spec 09). Tap an hour on the dial, then a minute; the hand
 * sweeps smoothly to each choice. Big round targets and no dragging, so it works for older hands.
 * `value`/`onChange` are 24-hour "HH:MM".
 */
const pad = (n: number) => String(n).padStart(2, '0');
const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
// Where a dial number sits: 12/0 at the top, clockwise. R is a fraction of the dial's half-size.
const pos = (i: number, count: number, r = 0.82) => {
  const a = (i / count) * 2 * Math.PI;
  return { x: 50 + 50 * r * Math.sin(a), y: 50 - 50 * r * Math.cos(a) };
};

export function ClockPicker({ value, onChange }: { value: string; onChange: (hhmm: string) => void }) {
  const [h24, mm] = value.split(':').map(Number);
  const ampm: 'AM' | 'PM' = h24 < 12 ? 'AM' : 'PM';
  const h12 = h24 % 12 || 12;
  const minute = Number.isFinite(mm) ? mm : 0;
  const [mode, setMode] = useState<'hours' | 'minutes'>('hours');

  const emit = (nextH12: number, nextMin: number, nextAmpm: 'AM' | 'PM') => {
    const h = nextAmpm === 'PM' ? (nextH12 % 12) + 12 : nextH12 % 12;
    onChange(`${pad(h)}:${pad(nextMin)}`);
  };
  const pickHour = (h: number) => {
    emit(h, minute, ampm);
    setMode('minutes');
  };
  const pickMinute = (m: number) => emit(h12, m, ampm);
  const setAmpm = (ap: 'AM' | 'PM') => emit(h12, minute, ap);

  // Hand angle: hours 30deg each, minutes 6deg each.
  const handAngle = mode === 'hours' ? (h12 % 12) * 30 : minute * 6;
  const items = mode === 'hours' ? HOURS : MINUTES;
  const activeIndex = mode === 'hours' ? HOURS.indexOf(h12) : Math.round(minute / 5) % 12;

  return (
    <div className="flex flex-col items-center">
      {/* The time, with the part being edited highlighted; tap to switch. */}
      <div className="mb-2 flex items-end justify-center gap-1" aria-live="polite">
        <button
          type="button"
          onClick={() => setMode('hours')}
          aria-pressed={mode === 'hours'}
          className={`rounded-xl px-1 text-[2.5rem] font-bold leading-none tabular-nums transition-colors ${mode === 'hours' ? 'text-tint-foreground' : 'text-muted-foreground'}`}
        >
          {h12}
        </button>
        <span className="pb-0.5 text-[2.5rem] font-bold leading-none text-muted-foreground">:</span>
        <button
          type="button"
          onClick={() => setMode('minutes')}
          aria-pressed={mode === 'minutes'}
          className={`rounded-xl px-1 text-[2.5rem] font-bold leading-none tabular-nums transition-colors ${mode === 'minutes' ? 'text-tint-foreground' : 'text-muted-foreground'}`}
        >
          {pad(minute)}
        </button>
        <div className="mb-1 ml-2 flex flex-col gap-1">
          {(['AM', 'PM'] as const).map((ap) => (
            <button
              key={ap}
              type="button"
              onClick={() => setAmpm(ap)}
              aria-pressed={ampm === ap}
              className={`rounded-lg px-2 py-0.5 text-sm font-bold transition-colors ${ampm === ap ? 'bg-tint text-tint-foreground' : 'text-muted-foreground'}`}
            >
              {ap}
            </button>
          ))}
        </div>
      </div>

      {/* The dial. */}
      <div className="clock-dial relative aspect-square w-[13.5rem] max-w-full rounded-full bg-secondary/60">
        {/* The hand sweeps to the choice. */}
        <div className="clock-hand" style={{ transform: `rotate(${handAngle}deg)` }} aria-hidden>
          <span className="clock-hand-line" />
          <span className="clock-hand-knob" />
        </div>
        <span className="clock-center" aria-hidden />
        {items.map((n, i) => {
          const { x, y } = pos(i, items.length);
          const active = i === activeIndex;
          return (
            <button
              key={n}
              type="button"
              onClick={() => (mode === 'hours' ? pickHour(n) : pickMinute(n))}
              aria-label={mode === 'hours' ? `${n} o'clock` : `${n} minutes`}
              className={`clock-num absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-lg font-semibold tabular-nums transition-colors ${active ? 'text-tint-foreground' : 'text-foreground'}`}
              style={{ left: `${x}%`, top: `${y}%` }}
            >
              <span className="relative z-10">{mode === 'hours' ? n : pad(n)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
