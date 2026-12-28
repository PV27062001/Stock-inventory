import type { InventoryItem } from '@/types';
import { bucketOf, timesOfDayOf, type TimeOfDay } from '@/lib/medicine-times';

/** One dose of one medicine today: a reminder time, or "Dose n" when the medicine has no times. */
export type Slot = { item: InventoryItem; slot: string; time?: string; sortKey: string };

/** Today's doses for one medicine: its reminder times, else "Dose 1…n" from pills per day. */
export const slotsFor = (item: InventoryItem): Slot[] => {
  if (item.reminderTimes?.length) {
    return item.reminderTimes.map((t) => ({ item, slot: t, time: t, sortKey: t }));
  }
  const n = Math.max(1, Number(item.dosage) || 1);
  return Array.from({ length: n }, (_, i) => ({ item, slot: `dose-${i + 1}`, sortKey: `99:${i}` }));
};

/** Every medicine's doses today, in time order. */
export const todaysSlots = (items: InventoryItem[]) =>
  items
    .filter((i) => i.category === 'Medicine')
    .flatMap(slotsFor)
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey));

/** Tablets used per day: doses a day × tablets each time (½, 1 or 2). */
export const perDay = (item: InventoryItem) =>
  Math.max(1, item.reminderTimes?.length || Number(item.dosage) || 1) * (item.doseAmount && item.doseAmount > 0 ? item.doseAmount : 1);

/** The time of day a dose belongs to (its saved time of day, else read from its clock time); null for "dose 1 of 3". */
export const todOf = (s: Slot): TimeOfDay | null => {
  if (!s.time) return null;
  const tods = timesOfDayOf(s.item);
  const i = (s.item.reminderTimes ?? []).indexOf(s.time);
  return s.item.timesOfDay?.length && i >= 0 && tods[i] ? tods[i] : bucketOf(s.time);
};
