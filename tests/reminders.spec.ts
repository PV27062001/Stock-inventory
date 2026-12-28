import { expect, test } from '@playwright/test';
import { buildReminders, DEFAULT_REMINDER_SETTINGS, type ReminderSettings } from '@/lib/reminders';
import { doseId } from '@/lib/dose-id';
import type { Slot } from '@/lib/medicine-doses';
import type { InventoryItem } from '@/types';

// The reminder rules from docs/specs/12-reminders.md: one reminder per time of day, at the time the
// Medicines screen shows; Taken stops today's
// ring (and marks it doneDate so the phone clears what is still showing), tomorrow rings again.

const NOW = new Date(2026, 11, 27, 7, 0, 0); // 27 Dec 2026, 7:00 in the morning
const TODAY = '2026-12-27';
const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m, 0, 0).getTime();

// Saved the current way: times of day with the shared clock times (Morning 9:00, Night 21:00 here).
const med = (id: string, name: string, times: string[]) =>
  ({ id, name, category: 'Medicine', quantity: 10, dosage: times.length, reminderTimes: times, timesOfDay: times.map((t) => (t < '11:00' ? 'm' : 'n')) }) as unknown as InventoryItem;
// Saved before times of day existed: only its own clock times.
const oldMed = (id: string, name: string, times: string[]) =>
  ({ id, name, category: 'Medicine', quantity: 10, dosage: times.length, reminderTimes: times }) as unknown as InventoryItem;
const slots = (...items: InventoryItem[]): Slot[] =>
  items.flatMap((item) => item.reminderTimes!.map((t) => ({ item, slot: t, time: t, sortKey: t })));

const DOLO = med('dolo', 'Dolo 650', ['09:00', '21:00']);
const ECO = med('eco', 'Ecosprin 75', ['09:00']);
const doses = slots(DOLO, ECO);

const settings: ReminderSettings = { ...DEFAULT_REMINDER_SETTINGS, milk: { ...DEFAULT_REMINDER_SETTINGS.milk, on: false }, power: { ...DEFAULT_REMINDER_SETTINGS.power, on: false } };
const build = (taken: string[] = [], over: Partial<Parameters<typeof buildReminders>[0]> = {}) =>
  buildReminders({ settings, doses, milkDefault: null, powerCuts: [], area: 'Thondamuthur', now: NOW, takenDoseIds: new Set(taken), ...over });
const byId = (list: ReturnType<typeof build>, id: string) => list.find((r) => r.id === id)!;

test('two Morning tablets make ONE reminder that lists both', () => {
  const list = build();
  expect(list.map((r) => r.id)).toEqual(['med-m', 'med-n']);
  const nine = byId(list, 'med-m');
  expect(nine.at).toBe(at(27, 9));
  expect(nine.body).toContain('Dolo 650');
  expect(nine.body).toContain('Ecosprin 75');
  expect(nine.doneDate).toBeUndefined();
  expect(nine.actions).toEqual([{ id: 'taken', label: 'Taken', url: '/medicines?taken=all&tod=m' }]);
});

test('one of two taken: still rings today, only for the one left', () => {
  const nine = byId(build([doseId(TODAY, 'dolo', '09:00')]), 'med-m');
  expect(nine.at).toBe(at(27, 9));
  expect(nine.body).not.toContain('Dolo 650');
  expect(nine.body).toContain('Ecosprin 75');
  expect(nine.doneDate).toBeUndefined();
});

test('all taken: no ring today, rings tomorrow, marked done today', () => {
  const list = build([doseId(TODAY, 'dolo', '09:00'), doseId(TODAY, 'eco', '09:00')]);
  const nine = byId(list, 'med-m');
  expect(nine.at).toBe(at(28, 9));
  expect(nine.doneDate).toBe(TODAY);
  // The 21:00 dose is separate and still rings tonight.
  expect(byId(list, 'med-n').at).toBe(at(27, 21));
  expect(byId(list, 'med-n').doneDate).toBeUndefined();
});

test('taken after the time has passed: tomorrow, still marked done (clears a ring left on screen)', () => {
  const later = new Date(2026, 11, 27, 9, 5);
  const nine = byId(build([doseId(TODAY, 'dolo', '09:00'), doseId(TODAY, 'eco', '09:00')], { now: later }), 'med-m');
  expect(nine.at).toBe(at(28, 9));
  expect(nine.doneDate).toBe(TODAY);
});

test('time passed and NOT taken: next ring is tomorrow, not marked done', () => {
  const later = new Date(2026, 11, 27, 9, 5);
  const nine = byId(build([], { now: later }), 'med-m');
  expect(nine.at).toBe(at(28, 9));
  expect(nine.doneDate).toBeUndefined();
});

test("yesterday's Taken does not stop today's ring", () => {
  const nine = byId(build([doseId('2026-12-26', 'dolo', '09:00'), doseId('2026-12-26', 'eco', '09:00')]), 'med-m');
  expect(nine.at).toBe(at(27, 9));
  expect(nine.doneDate).toBeUndefined();
});

test('a time switched off on this phone makes no reminder', () => {
  const list = build([], { settings: { ...settings, medicine: { ...settings.medicine, muted: ['09:00'] } } });
  expect(list.map((r) => r.id)).toEqual(['med-n']);
});

test('the same tablet listed twice at one time is shown once', () => {
  const list = build([], { doses: [...doses, ...slots(med('dolo', 'Dolo 650', ['09:00']))] });
  expect(byId(list, 'med-m').body.match(/Dolo 650/g)).toHaveLength(1);
});

test('an older medicine saved at its own 8:30 rings with Morning, at the time the screen shows', () => {
  const list = build([], { doses: [...doses, ...slots(oldMed('gly', 'Glycomet 500', ['08:30']))] });
  const morning = byId(list, 'med-m');
  expect(list.filter((r) => r.kind === 'medicine')).toHaveLength(2); // no extra 8:30 reminder
  expect(morning.at).toBe(at(27, 9));
  expect(morning.body).toContain('Glycomet 500');
  // ...and "Ring the phone: off" for Morning silences it too.
  const off = build([], { doses: [...doses, ...slots(oldMed('gly', 'Glycomet 500', ['08:30']))], settings: { ...settings, medicine: { ...settings.medicine, muted: ['09:00'] } } });
  expect(off.map((r) => r.id)).toEqual(['med-n']);
});

test('only older medicines: Morning rings at the default 8:00 the screen shows', () => {
  const list = build([], { doses: slots(oldMed('a', 'Old A', ['09:00']), oldMed('b', 'Old B', ['08:30'])) });
  expect(list.map((r) => [r.id, r.at])).toEqual([['med-m', at(27, 8)]]);
  expect(byId(list, 'med-m').body).toContain('Old A');
  expect(byId(list, 'med-m').body).toContain('Old B');
});

test('milk saved today: rings tomorrow and is marked done', () => {
  const s = { ...settings, milk: { ...DEFAULT_REMINDER_SETTINGS.milk, on: true, time: '07:30' } };
  const open = byId(build([], { settings: s, milkDefault: 1 }), 'milk');
  expect(open.at).toBe(at(27, 7, 30));
  expect(open.doneDate).toBeUndefined();
  const saved = byId(build([], { settings: s, milkDefault: 1, milkSavedToday: true }), 'milk');
  expect(saved.at).toBe(at(28, 7, 30));
  expect(saved.doneDate).toBe(TODAY);
});
