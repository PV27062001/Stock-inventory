# 09 · Medicines

> New session: read `docs/SPEC.md`, then this file (and `02-personal-stock.md`, which owns the
> medicine items). Task: …

## Purpose
Help the parents take the right medicine at the right time and never run out.

## Screens (simple, premium; owner's choice 27 Dec 2026)
Target design: `claude-workspace/SimpleStock/medicines-premium-prototype.html`. One question per
screen, big targets, no technical words, Tamil throughout.

| Route | What it does |
|---|---|
| `/medicines` | `ModuleHeader` (date in the subtitle). **Next card**: the next time of day with untaken tablets ("Next · காலை", "8:00 AM", "Morning · 2 to take"), small capsule icons, a progress ring (taken/total today) and one **I took them · எடுத்தேன்** that takes every untaken tablet of that time (`DoneScreen` + Undo). "All done" when nothing is left. **Morning / Afternoon / Evening / Night** sections: the heading has a **bell button with the time** (or "Off · time") that opens `TimeSheet`; one white card per section with a row per tablet (capsule, name, "1 tablet · after food", "Taken 8:05") and a **round tick** on the right: tap to take, tap again to undo (Undo bar). Medicines without any time (older entries) get a "Choose when to take it" row to `/medicines/add?id=…&step=when`. **Buy soon** (7 days or fewer) as a quiet amber-dot row to `/medicines/list`. Two big buttons: **My medicines** and **Add medicine**. |
| `TimeSheet` (on `/medicines`) | "Morning reminder · for all morning tablets": the time in big print, **−15 / +15 min**, six quick times for that part of the day, **Ring the phone** on/off, **Save**. Saving moves that time of day for every medicine at it (`reminderTimes` updated in Firestore; a dose already ticked today is re-marked under the new time) and stores "Ring off" as `reminders-v1` `medicine.muted` (clock times, this phone only). Undo restores. |
| `/medicines/add` | Add in 4 steps with a thin progress bar and steps that slide: **1 name** (type 2–3 letters; suggestions from the medicine list), **2 when** (Morning/Afternoon/Evening/Night tiles with their shared times, several allowed; Before/After food switch), **3 each time** (½ / 1 / 2, drawn as tablets), **4 tablets at home** (Keypad with 10/15/30/60, Skip). Then **All set?**: every detail as a tappable line, "The phone will remind at …", **Save medicine**. `?id=` opens the same check screen to change a medicine (each line jumps to its step; Done returns), **Save changes**, and **Stop this medicine** (two taps: "Tap again to stop it"). No longer the shared stock form. |
| `/medicines/list` | **My medicines**: per medicine a capsule, when / how much / food, a thin "lasts N days" bar (amber at 7 days or fewer), tablets left, **Bought more** (sheet: +10 / +15 / +30 / +60, with Undo), tap to change (`/medicines/add?id=`). |

**Deep link** `/medicines?taken=<medicineId>&slot=<HHMM>` (from the reminder's Taken action): once items and today's doses are loaded it marks that dose taken (idempotent), shows `DoneScreen`, then `router.replace('/medicines')`. Wrapped in Suspense for `useSearchParams`.

## Times of day (`src/lib/medicine-times.ts`)
- Every medicine has `timesOfDay` (`m` morning, `a` afternoon, `e` evening, `n` night). Each time of day has ONE clock time shared by its medicines (defaults 08:00, 14:00, 18:00, 21:00), read from the medicines (`clocksFrom`).
- The clock times stay in each medicine's `reminderTimes` (same order as `timesOfDay`), so dose records, the alarms (12-reminders) and the Taken link keep working. Older medicines without `timesOfDay` are read from their clock times (`bucketOf`: before 11:00 morning, before 16:00 afternoon, before 19:30 evening, else night).
- `doseAmount` (½, 1 or 2 tablets each time, default 1) and `withFood` ('before' | 'after') are new item fields.

## Design
- Premium look, Medicines only (SPEC §5 "App look", note): a soft grey page (`--background` 240 11% 97%) with white `med-card` cards and a gentle shadow; dark mode uses Google dark greys without shadow. `med-pri` is the gradient main button. Two-tone capsule icons in a stable colour per medicine (`Capsule`, `capsuleIndex`, identity colours fixed in both themes). Components in `src/components/medicines/parts.tsx`.
- Motion (globals.css "Medicines"): round ticks fill with a pop, the progress ring and "lasts" bars animate, choice tiles ring and pop their tick, add steps slide in the direction you move, the time number settles, the switch springs, sheets spring up. All off with reduce motion.

## Behaviour
- Medicines are the `inventory` items with `category: 'Medicine'` (02), so they are entered once.
- A medicine's doses today are its `reminderTimes`.
- Taking a dose writes `users/{uid}/medicineDoses/{date}_{itemId}_{slot}` and lowers `quantity` by the tablets each time (½, 1 or 2); undo deletes it and adds them back, reading the current count. A failed save is undone on screen and says so.
- Days left = tablets left ÷ (doses a day × tablets each time). Buy soon at 7 days or fewer.

## Data
- `users/{uid}/medicineDoses/{id}`: `itemId`, `date` (local YYYY-MM-DD), `slot`, `takenAt`.
  Read with `date == today`. Service: `src/firebase/apps/household.ts`.

## Verify
- Simple premium rebuild (27 Dec 2026): `tsc` clean, production `next build` passes. Harness walk-through at 360 light and 412 dark: home, tick and undo, time sheet (open, ±15, quick times, switch, Save), all 4 add steps to the check screen, My medicines, Bought more sheet, edit screen and the two-tap Stop; no overflow, targets >= 44px, no page errors. Not yet on a real phone; the muted alarm and the time move are not tested with real alarms.
- v3 restyle (27 Dec 2026): `tsc` clean and production `next build` passes. Every route measured in the harness at 360 light and 412 dark, with data and empty (no overflow, targets >= 44px, text >= 12px, light top), and screenshots compared with the prototype. Not yet on a real phone.
- v2 classic rebuild (Dec 2026, superseded): `npx tsc --noEmit` clean for these files. Not rendered, not run on a device (build and dev server were off limits during the parallel build).
- Earlier redesign (6 Dec 2026, production build, sample data): Take marks Taken and counts one pill off with Undo; Undo restores. **Still to run:** the full layout sweep (360/393, light/dark) of the v2 screens and a real phone.

## Open
- Not yet on a real phone. The deep link and the reminders row are untested on a device. Alarms are scheduled by the reminders module (12-reminders.md).
- `quantity` is assumed to count pills; a medicine entered in strips counts strips.

## Opens at once (27 Dec 2026)
- Owner: the app felt like "lazy loading". Medicines, My medicines and Stock re-read every item from
  the server on each open (a loading screen each time), and Medicines re-read today's ticks too.
- `useInventory` keeps the items in memory and on the phone (`inventory-cache-v1`, one account) and
  shows them at once, refreshing quietly; changes made on a screen are kept. Medicines shows today's
  ticks from Firestore's live on-device cache (`useDosesForDay`, read-your-writes; spec 12), so a tap
  shows at once and offline. The reminder's
  Taken link waits for the fresh list, so a tablet is never counted off the stock twice.
- Sign-out removes `money-cache-v1` and `inventory-cache-v1` (doses are no longer kept outside Firestore).
- Taking several tablets ("I took them", or the reminder's Taken) marks them together, then updates
  the stock.
- Measured in the harness with reads slowed to 1.5 s: second open of Medicines 30 ms, My medicines
  25 ms, Stock 30 ms, no loading screen (`pw-e2e/speed.spec.ts`). 320/360/412 layout checks pass.

## Review fixes (27 Dec 2026)
- Tablet counts change with `adjustQuantity` (server-side `increment`), on Medicines and on My
  medicines "Bought more" and its Undo; screens show a count below 0 as 0.
- `useInventory` keeps items only after a real read (or the kept copy), never an empty list from a
  failed first read. Sign-out clears the kept items in memory (`clearInventoryKept`).

## Clock time picker and snappier tick (28 Dec 2026)
- The reminder time sheet (change a time of day from the Medicines home) now has an **analog clock
  picker** (`src/components/medicines/clock-picker.tsx`): the big time shows at the top (tap the hour
  or minute to choose which the dial sets, with AM/PM); tap an hour on the dial, then a minute; the
  hand sweeps to each choice (CSS transition). Below it, three common times for that time of day stay
  as a one-tap fast path, then Ring the phone and Save. Tap targets are ≥ 44px and there is no
  dragging, so it works for older hands; the whole sheet fits a phone at 320–412px (no scroll).
- The "I took them" / reminder-Taken success tick (`DoneScreen`) is snappier: it clears after 1.8 s
  (was 2.5 s), a GPay-style confirmation.
- Verified in the harness: pick hour→minute updates the time and moves the hand; AM/PM switches; a
  common-time chip and Save work; no horizontal overflow at 320px (screenshot checked). `pw-e2e/clock.spec.ts`.
