'use client';

import { useEffect, useState } from 'react';
import { Check, Moon, Sun, Sunrise, Sunset, type LucideIcon } from 'lucide-react';
import { BiLabel, BottomSheet } from '@/components/apps/shared';
import { TOD, addMinutes, clockLabel, type TimeOfDay } from '@/lib/medicine-times';

/** Icon for each time of day. */
export const TOD_ICON: Record<TimeOfDay, LucideIcon> = { m: Sunrise, a: Sun, e: Sunset, n: Moon };

/* Identity colours for the capsule icons: the same in light and dark, so a tablet keeps its colour. */
const CAPSULE = [
  ['#e9a23b', '#fdf1dc'],
  ['#4f7df0', '#e6edfd'],
  ['#e0457b', '#fde8ef'],
  ['#2fa784', '#e1f5ee'],
  ['#8b5cf6', '#efe9fe'],
];
/** Stable colour index for a medicine id. */
export const capsuleIndex = (id: string) => [...id].reduce((s, c) => s + c.charCodeAt(0), 0) % CAPSULE.length;

/** A two-tone capsule in a soft tile, coloured per medicine. */
export function Capsule({ index, size = 48 }: { index: number; size?: number }) {
  const [a, b] = CAPSULE[index % CAPSULE.length];
  return (
    <span className="flex shrink-0 items-center justify-center" style={{ width: size, height: size, borderRadius: size * 0.31, background: b }} aria-hidden>
      <svg viewBox="0 0 32 32" width={size * 0.62} height={size * 0.62}>
        <g transform="rotate(-35 16 16)">
          <rect x="6" y="11" width="20" height="10" rx="5" fill="#fff" stroke={a} strokeWidth="1.6" />
          <path d="M11 11h5v10h-5a5 5 0 0 1 0-10z" fill={a} />
          <rect x="18" y="13.2" width="5" height="1.6" rx=".8" fill="#fff" opacity=".9" />
        </g>
      </svg>
    </span>
  );
}

/** Round tick on the right of a tablet row: outline when not taken, filled app colour (with a pop) when taken. */
export function RoundCheck({ on }: { on: boolean }) {
  return (
    <span className="med-check" data-on={on} aria-hidden>
      <Check className="h-6 w-6" strokeWidth={2.6} />
    </span>
  );
}

/**
 * Change one time of day's reminder, right from the Medicines home: the time in big print, −/+ 15 min,
 * six quick times, "Ring the phone" on/off, Save. Applies to every medicine at that time of day.
 */
export function TimeSheet({
  tod,
  clock,
  ring,
  onClose,
  onSave,
}: {
  tod: TimeOfDay | null;
  clock: string;
  ring: boolean;
  onClose: () => void;
  onSave: (clock: string, ring: boolean) => void | Promise<void>;
}) {
  const [draft, setDraft] = useState(clock);
  const [on, setOn] = useState(ring);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (tod) {
      setDraft(clock);
      setOn(ring);
      setSaving(false);
    }
  }, [tod, clock, ring]);
  if (!tod) return null;
  const t = TOD[tod];
  const Icon = TOD_ICON[tod];
  const [time, ampm] = clockLabel(draft).split(' ');
  const quick = 'flex h-12 items-center justify-center rounded-2xl text-base font-semibold transition-colors';
  return (
    <BottomSheet open title={`${t.en} reminder`} description={`${t.ta} நினைவூட்டல் · for all ${t.en.toLowerCase()} tablets`} onClose={onClose}>
      <div className="flex items-center justify-center gap-3 pt-1">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-tint text-tint-foreground">
          <Icon className="h-6 w-6" aria-hidden />
        </span>
        <p className="text-[3.5rem] font-bold leading-none tracking-tight tabular-nums" aria-live="polite">
          <span key={draft} className="med-tick-num">{time}</span>
          <span className="ml-1 text-2xl font-semibold text-muted-foreground">{ampm}</span>
        </p>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button type="button" onClick={() => setDraft(addMinutes(draft, -15))} className="med-card h-16 text-lg font-semibold active:scale-[0.97]">
          − 15 min
        </button>
        <button type="button" onClick={() => setDraft(addMinutes(draft, 15))} className="med-card h-16 text-lg font-semibold active:scale-[0.97]">
          + 15 min
        </button>
      </div>
      <div className="mt-2.5 grid grid-cols-3 gap-2">
        {t.quick.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => setDraft(q)}
            aria-pressed={draft === q}
            className={`${quick} ${draft === q ? 'bg-tint text-tint-foreground ring-2 ring-inset ring-primary' : 'med-card'}`}
          >
            {clockLabel(q)}
          </button>
        ))}
      </div>
      <button type="button" onClick={() => setOn(!on)} className="med-card mt-3 flex w-full items-center gap-3 px-4 py-3 text-left" aria-pressed={on}>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold">Ring the phone</span>
          <span className="block text-sm text-muted-foreground">போனில் ஒலிக்கும்</span>
        </span>
        <span className="med-switch" data-on={on} aria-hidden />
      </button>
      <button
        type="button"
        disabled={saving}
        onClick={async () => {
          setSaving(true);
          try {
            await onSave(draft, on);
          } finally {
            setSaving(false);
          }
        }}
        className="med-pri mt-4 flex h-16 w-full items-center justify-center gap-2 rounded-[1.25rem] text-lg font-semibold active:scale-[0.98] disabled:opacity-60"
      >
        <Check className="h-6 w-6" aria-hidden /> <BiLabel en="Save" ta="சேமி" />
      </button>
    </BottomSheet>
  );
}
