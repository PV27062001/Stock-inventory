import type { InventoryItem } from '@/types';

/**
 * Times of day for medicines (spec 09 "Times of day"). Every medicine is taken at one or more of
 * Morning / Afternoon / Evening / Night; each time of day has one clock time shared by all its
 * medicines. The clock times stay in each medicine's `reminderTimes` (HH:MM, same order as
 * `timesOfDay`), so dose records, alarms and the reminder's Taken link keep working unchanged.
 */
export type TimeOfDay = 'm' | 'a' | 'e' | 'n';
export const TIMES_OF_DAY: TimeOfDay[] = ['m', 'a', 'e', 'n'];

export const TOD: Record<TimeOfDay, { en: string; ta: string; clock: string; quick: string[] }> = {
  m: { en: 'Morning', ta: 'காலை', clock: '08:00', quick: ['06:30', '07:00', '07:30', '08:00', '08:30', '09:00'] },
  a: { en: 'Afternoon', ta: 'மதியம்', clock: '14:00', quick: ['12:30', '13:00', '13:30', '14:00', '14:30', '15:00'] },
  e: { en: 'Evening', ta: 'மாலை', clock: '18:00', quick: ['17:00', '17:30', '18:00', '18:30', '19:00', '19:30'] },
  n: { en: 'Night', ta: 'இரவு', clock: '21:00', quick: ['20:00', '20:30', '21:00', '21:30', '22:00', '22:30'] },
};

const toMin = (hhmm: string) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
};
export const fromMin = (v: number) => {
  const x = ((v % 1440) + 1440) % 1440;
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
};
export const addMinutes = (hhmm: string, d: number) => fromMin(toMin(hhmm) + d);

/** "08:00" → "8:00 AM". */
export const clockLabel = (hhmm: string) => {
  const v = toMin(hhmm);
  const h = Math.floor(v / 60);
  return `${((h + 11) % 12) + 1}:${String(v % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

/** Which time of day a clock time belongs to (for medicines saved before times of day existed). */
export const bucketOf = (hhmm: string): TimeOfDay => {
  const v = toMin(hhmm);
  return v < 11 * 60 ? 'm' : v < 16 * 60 ? 'a' : v < 19 * 60 + 30 ? 'e' : 'n';
};

const VALID = new Set<string>(TIMES_OF_DAY);
/** The medicine's times of day: saved ones, else read from its clock times; [] when it has none. */
export const timesOfDayOf = (item: InventoryItem): TimeOfDay[] => {
  const saved = (item.timesOfDay ?? []).filter((k): k is TimeOfDay => VALID.has(k));
  if (saved.length) return TIMES_OF_DAY.filter((k) => saved.includes(k));
  const fromClock = new Set((item.reminderTimes ?? []).map(bucketOf));
  return TIMES_OF_DAY.filter((k) => fromClock.has(k));
};

/** Tablets each time (½, 1 or 2); 1 when not set. */
export const doseAmountOf = (item: InventoryItem) => (item.doseAmount && item.doseAmount > 0 ? item.doseAmount : 1);
export const amountText = (a: number) => (a === 0.5 ? '½' : Number.isInteger(a) ? String(a) : String(a));
export const tabletWord = (a: number) => `${amountText(a)} tablet${a > 1 ? 's' : ''}`;
export const foodText = (f?: string) => (f === 'before' ? 'before food' : f === 'after' ? 'after food' : '');
export const foodTa = (f?: string) => (f === 'before' ? 'சாப்பாட்டுக்கு முன்' : f === 'after' ? 'சாப்பிட்ட பின்' : '');

/** The shared clock time of each time of day, read from the medicines (first one wins), else the default. */
export function clocksFrom(medicines: InventoryItem[]): Record<TimeOfDay, string> {
  const out = { m: TOD.m.clock, a: TOD.a.clock, e: TOD.e.clock, n: TOD.n.clock };
  const done = new Set<TimeOfDay>();
  for (const med of medicines) {
    const tods = timesOfDayOf(med);
    const times = med.reminderTimes ?? [];
    if (med.timesOfDay?.length && times.length === tods.length) {
      tods.forEach((k, i) => {
        if (!done.has(k) && times[i]) {
          out[k] = times[i];
          done.add(k);
        }
      });
    }
  }
  return out;
}

/** The fields to save for a medicine taken at `tods`, with today's shared clocks. */
export const scheduleFields = (tods: TimeOfDay[], clocks: Record<TimeOfDay, string>) => {
  const ordered = TIMES_OF_DAY.filter((k) => tods.includes(k));
  return { timesOfDay: ordered, reminderTimes: ordered.map((k) => clocks[k]), dosage: ordered.length, dailyAlert: true };
};
