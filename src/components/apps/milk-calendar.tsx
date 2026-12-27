'use client';

import { dayLabel, daysInMonth, monthStart } from '@/lib/dates';
import { litreText, litres } from '@/lib/milk';
import type { MilkEntry } from '@/firebase/apps/household';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** One clean month card: the litres under each day. Tap a day to enter or change it. */
export function MilkCalendar({
  month,
  byDay,
  today,
  onPick,
}: {
  month: string;
  byDay: Map<string, MilkEntry>;
  today: string;
  onPick: (date: string) => void;
}) {
  const first = monthStart(month);
  const cells: (string | null)[] = [
    ...Array<null>(first.getDay()).fill(null),
    ...Array.from({ length: daysInMonth(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`),
  ];

  return (
    <section className="rounded-3xl bg-card px-2 py-3" aria-label="Calendar">
      <div className="grid grid-cols-7 text-center text-sm font-medium text-muted-foreground">
        {WEEKDAYS.map((d, i) => (
          <span key={i} className="py-2">
            {d}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {cells.map((date, i) => {
          if (!date) return <span key={`b${i}`} />;
          const e = byDay.get(date);
          const future = date > today;
          return (
            <button
              key={date}
              type="button"
              disabled={future}
              onClick={() => onPick(date)}
              aria-label={`${dayLabel(date)}: ${e ? (e.litres > 0 ? litres(e.litres) : 'no milk') : 'not entered'}`}
              className="flex h-16 flex-col items-center justify-center disabled:opacity-30"
            >
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-full text-lg font-semibold ${
                  date === today ? 'bg-primary text-primary-foreground' : 'text-foreground'
                }`}
              >
                {Number(date.slice(8))}
              </span>
              <span className="h-5 text-sm leading-5 text-muted-foreground tabular-nums">{e ? (e.litres > 0 ? litreText(e.litres) : '–') : ''}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** The last seven days in one grey card: today is the filled circle. Tap a day to enter or change it. */
export function MilkWeek({
  days,
  byDay,
  today,
  onPick,
}: {
  days: string[];
  byDay: Map<string, MilkEntry>;
  today: string;
  onPick: (date: string) => void;
}) {
  return (
    <section className="rounded-3xl bg-card px-2 py-3" aria-label="This week">
      <div className="grid grid-cols-7">
        {days.map((date) => {
          const e = byDay.get(date);
          const wd = WEEKDAYS[new Date(`${date}T12:00:00`).getDay()];
          return (
            <button
              key={date}
              type="button"
              onClick={() => onPick(date)}
              aria-label={`${dayLabel(date)}: ${e ? (e.litres > 0 ? litres(e.litres) : 'no milk') : 'not entered'}`}
              className="flex min-h-16 flex-col items-center justify-center gap-0.5"
            >
              <span className="text-sm font-medium text-muted-foreground">{wd}</span>
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-full text-lg font-semibold ${
                  date === today ? 'bg-primary text-primary-foreground' : 'text-foreground'
                }`}
              >
                {Number(date.slice(8))}
              </span>
              <span className="h-4 text-xs leading-4 text-muted-foreground tabular-nums">{e ? (e.litres > 0 ? litreText(e.litres) : '–') : ''}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
