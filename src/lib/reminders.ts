/**
 * Reminder settings (kept on this phone) and the pure builder that turns doses, the milk default and
 * planned power cuts into native alarms. See docs/specs/12-reminders.md.
 */
import type { NativeReminder, ReminderSound, ReminderStyle } from '@/lib/native';
import { todOf, type Slot } from '@/lib/medicine-doses';
import { areaWords, matchesArea, type PowerCut } from '@/lib/power-cuts';
import { litreText } from '@/lib/milk';
import { dayKey, timeLabel } from '@/lib/dates';
import { doseId } from '@/lib/dose-id';
import { TIMES_OF_DAY, TOD, clocksFrom } from '@/lib/medicine-times';

export const REMINDERS_KEY = 'reminders-v1';

export type MedicineReminder = {
  on: boolean;
  style: ReminderStyle;
  sound: ReminderSound;
  soundName?: string;
  /** Medicines only: clock times (HH:MM) that must not ring on this phone (Medicines home, "Ring the phone"). */
  muted?: string[];
};
export type TimedReminder = MedicineReminder & { time: string }; // 'HH:MM'
export type ReminderSettings = { medicine: MedicineReminder; milk: TimedReminder; power: TimedReminder };

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  medicine: { on: true, style: 'full', sound: 'alarm' },
  milk: { on: true, time: '07:30', style: 'popup', sound: 'notification' },
  power: { on: true, time: '19:00', style: 'popup', sound: 'notification' },
};

const STYLES: ReminderStyle[] = ['full', 'popup'];
const SOUNDS: ReminderSound[] = ['alarm', 'notification', 'silent', 'custom'];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function clean<T extends MedicineReminder>(raw: unknown, base: T): T {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out = { ...base };
  if (typeof r.on === 'boolean') out.on = r.on;
  if (STYLES.includes(r.style as ReminderStyle)) out.style = r.style as ReminderStyle;
  if (SOUNDS.includes(r.sound as ReminderSound)) out.sound = r.sound as ReminderSound;
  if (typeof r.soundName === 'string' && r.soundName) out.soundName = r.soundName.slice(0, 120);
  if (Array.isArray(r.muted)) out.muted = r.muted.filter((x): x is string => typeof x === 'string' && TIME.test(x)).slice(0, 8);
  if ('time' in base && typeof r.time === 'string' && TIME.test(r.time)) (out as unknown as TimedReminder).time = r.time;
  return out;
}

export function loadReminderSettings(): ReminderSettings {
  const d = DEFAULT_REMINDER_SETTINGS;
  try {
    const raw = JSON.parse(localStorage.getItem(REMINDERS_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      return { medicine: clean(raw.medicine, d.medicine), milk: clean(raw.milk, d.milk), power: clean(raw.power, d.power) };
    }
  } catch {
    /* storage unavailable or damaged: defaults */
  }
  return d;
}

export function saveReminderSettings(s: ReminderSettings) {
  try {
    localStorage.setItem(REMINDERS_KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable: this visit only */
  }
}

const LATE_KEY = 'reminders-late-v1';

/** Late power-cut reminders already sent: id -> time (ms) they were set to ring. Pruned after two days. */
export function loadLate(now = Date.now()): Record<string, number> {
  const out: Record<string, number> = {};
  try {
    const raw = JSON.parse(localStorage.getItem(LATE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      for (const [id, at] of Object.entries(raw)) if (typeof at === 'number' && at > now - 2 * 86400000) out[id] = at;
    }
  } catch {
    /* storage unavailable or damaged: none */
  }
  return out;
}

export function saveLate(late: Record<string, number>) {
  try {
    localStorage.setItem(LATE_KEY, JSON.stringify(late));
  } catch {
    /* storage unavailable: it may ring again after a reload */
  }
}

/** "07:30" or "9:00 am" to [h, m], or null. */
function parseTime(t: string): [number, number] | null {
  const m = /^\s*(\d{1,2}):(\d{2})\s*(am|pm)?\s*$/i.exec(t);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  if (m[3]) {
    h = h % 12;
    if (m[3].toLowerCase() === 'pm') h += 12;
  }
  return h > 23 || min > 59 ? null : [h, min];
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Next time h:m happens after `now` (today if still ahead, otherwise tomorrow). */
function nextDaily(now: Date, h: number, m: number): number {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0);
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
  return d.getTime();
}

/** If `at` falls on today's date, the next ring is tomorrow at the same time. */
function skipToday(at: number, now: Date): number {
  const d = new Date(at);
  return dayKey(d) === dayKey(now) ? d.setDate(d.getDate() + 1) : at;
}

export type BuildInput = {
  settings: ReminderSettings;
  doses: Slot[]; // medicine dose slots (see medicine-doses.ts)
  milkDefault: number | null; // default litres, null when milk is not set up
  powerCuts: PowerCut[];
  area: string;
  now: Date;
  takenDoseIds?: Set<string>; // ids of today's doses already taken (medicineDoses); those skip today
  milkSavedToday?: boolean; // today's milk entry already exists; skip today
  late?: Record<string, number>; // late power reminders already sent (see loadLate)
  onLate?: (id: string, at: number) => void; // called for each late power reminder newly created
};

export function buildReminders({ settings, doses, milkDefault, powerCuts, area, now, takenDoseIds, milkSavedToday, late = {}, onLate }: BuildInput): NativeReminder[] {
  const out: NativeReminder[] = [];

  if (settings.medicine.on) {
    // ONE reminder per time of day (Morning, Afternoon, Evening, Night), at the clock time the
    // Medicines screen shows for it, listing every tablet then (spec 12 "One reminder per time of
    // day"). Taken on it covers them all; switching the time off on Medicines silences it.
    // Per-tablet reminders rang twice at one time, kept ringing after Taken on the other one, and
    // older medicines saved with their own time (9:00 under an 8:00 Morning) ignored "off".
    const today = dayKey(now);
    const clocks = clocksFrom([...new Map(doses.map((s) => [s.item.id, s.item])).values()]);
    for (const k of TIMES_OF_DAY) {
      const slots = doses.filter((s, i) => todOf(s) === k && doses.findIndex((x) => x.item.id === s.item.id && todOf(x) === k) === i);
      const t = slots.length ? parseTime(clocks[k]) : null;
      if (!t) continue;
      const clock = `${pad(t[0])}:${pad(t[1])}`;
      if (settings.medicine.muted?.includes(clock)) continue; // switched off for this time of day
      const left = slots.filter((s) => !takenDoseIds?.has(doseId(today, s.item.id, s.slot)));
      const allTaken = left.length === 0;
      const at = nextDaily(now, t[0], t[1]);
      const line = (s: Slot) => {
        const amount = s.item.doseAmount && s.item.doseAmount > 0 ? s.item.doseAmount : 1;
        const food = s.item.withFood === 'before' ? ', before food' : s.item.withFood === 'after' ? ', after food' : '';
        return `${s.item.name} · ${amount === 0.5 ? '½' : amount} tablet${amount > 1 ? 's' : ''}${food}`;
      };
      out.push({
        id: `med-${k}`,
        kind: 'medicine',
        title: `${TOD[k].en} tablets · ${timeLabel(clock)}`,
        body: (allTaken ? slots : left).map(line).join('\n'),
        // Everything at this time of day already taken today: no ring today, and the phone clears
        // any notification, ringing or snooze still around for it (doneDate).
        at: allTaken ? skipToday(at, now) : at,
        ...(allTaken ? { doneDate: today } : {}),
        repeatDaily: true,
        style: settings.medicine.style,
        sound: settings.medicine.sound,
        url: '/medicines',
        actions: [{ id: 'taken', label: 'Taken', url: `/medicines?taken=all&tod=${k}` }],
      });
    }
  }

  if (settings.milk.on && milkDefault && milkDefault > 0) {
    const t = parseTime(settings.milk.time);
    if (t) {
      const text = litreText(milkDefault);
      const at = nextDaily(now, t[0], t[1]);
      out.push({
        id: 'milk',
        kind: 'milk',
        title: 'Milk',
        body: `Tap to save ${text} L`,
        at: milkSavedToday ? skipToday(at, now) : at,
        ...(milkSavedToday ? { doneDate: dayKey(now) } : {}),
        repeatDaily: true,
        style: settings.milk.style,
        sound: settings.milk.sound,
        url: '/milk',
        actions: [
          { id: 'save', label: `Save ${text} L`, url: '/milk?add=default' },
          { id: 'open', label: 'Open milk', url: '/milk' },
        ],
      });
    }
  }

  if (settings.power.on) {
    const t = parseTime(settings.power.time);
    const words = areaWords(area);
    if (t && words.length) {
      const perDate = new Map<string, number>();
      for (const c of powerCuts) {
        if (!matchesArea(c, words)) continue;
        const [y, mo, d] = c.date.split('-').map(Number);
        if (!y || !mo || !d) continue;
        let at = new Date(y, mo - 1, d - 1, t[0], t[1], 0, 0).getTime(); // the evening before
        const n = perDate.get(c.date) ?? 0;
        const id = n === 0 ? `power-${c.date}` : `power-${c.date}-${n + 1}`;
        perDate.set(c.date, n + 1);
        if (at <= now.getTime()) {
          // The evening-before time has passed. If the cut has not started, ring once, a minute from now.
          const from = parseTime(c.from);
          const start = from ? new Date(y, mo - 1, d, from[0], from[1], 0, 0).getTime() : 0;
          if (start <= now.getTime()) continue;
          if (late[id] === undefined) {
            at = now.getTime() + 60000;
            onLate?.(id, at);
          } else if (late[id] > now.getTime()) at = late[id]; // still pending: keep it through a resync
          else continue; // already rang
        }
        out.push({
          id,
          kind: 'power',
          title: c.date === dayKey(now) ? 'Power cut today' : 'Power cut tomorrow',
          body: `${timeLabel(c.from)} – ${timeLabel(c.to)} · ${c.substation}`,
          at,
          repeatDaily: false,
          style: settings.power.style,
          sound: settings.power.sound,
          url: '/gold-power',
          actions: [],
        });
      }
    }
  }

  return out;
}
