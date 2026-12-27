# 09 · Medicines

> New session: read `docs/SPEC.md`, then this file (and `02-personal-stock.md`, which owns the
> medicine items). Task: …

## Purpose
Help the parents take the right medicine at the right time and never run out.

## Screens
| Route | What it does |
|---|---|
| `/medicines` | `ModuleHeader`. **Next dose** answer card (the next untaken dose, time and medicine; "Due now" in `text-warn` from 30 min before; "All done today" in `text-ok`). **Today's doses** grouped by time in one hairline card, each row with a 48px **Taken** button that opens `DoneScreen` and an Undo bar; a taken row shows the time and "Not taken?". A **Dose reminders · On · Change** row links to `/settings/reminders` (reads `reminders-v1` `medicine.on` from localStorage, defaults to on). **All medicines** view: hairline list with pills left, days left, and "Refill soon" as small `text-warn` text. |
| `/medicines/add` | Re-export of the shell-owned add form (`@/app/add-item/page`, see 02); restyled there, not here. Returns to `/medicines`. `?id=` edits. |

**Deep link** `/medicines?taken=<medicineId>&slot=<HHMM>` (from the reminder's Taken action): once items and today's doses are loaded it marks that dose taken (idempotent: nothing changes if already taken), shows `DoneScreen`, then `router.replace('/medicines')`. The page is wrapped in Suspense for `useSearchParams`. The slot is matched against the dose's time as HHMM (e.g. 0800) or its raw slot id.

## Design (v3, Google-app style, 27 Dec 2026)
- SPEC §5 "App look (v3)": light top, soft grey `rounded-3xl bg-card` cards with no border on a white page, pill buttons (one filled main action in the app colour, tonal = soft tint), 40px round icons, sentence-case titles, status as coloured text. The app icon sits in a tint circle in the header. Target: `claude-workspace/SimpleStock/v3-google-style-prototype.html`.
- Today: "N of M taken" card with a thin progress bar; low-stock row; one card per dose time with a round icon (tint when due, tick when taken), tablets in a nested white box, Taken = filled pill when due, tonal otherwise.

## Behaviour
- Medicines are the `inventory` items with `category: 'Medicine'` (02), so they are entered once.
- A medicine's doses today are its `reminderTimes` ("9:00 am"), else `dosage` slots ("Dose 1…n").
- Taking a dose writes `users/{uid}/medicineDoses/{date}_{itemId}_{slot}` and lowers the item's
  `quantity` by one; undo (Undo bar or "Not taken?") deletes it and adds the pill back, reading the current pill count. A failed save is undone on screen
  and says so.
- Days left = pills left ÷ doses a day. Refill when 5 days or fewer are left, or at the item's
  `lowStockThreshold`.

## Data
- `users/{uid}/medicineDoses/{id}`: `itemId`, `date` (local YYYY-MM-DD), `slot`, `takenAt`.
  Read with `date == today`. Service: `src/firebase/apps/household.ts`.

## Verify
- v3 restyle (27 Dec 2026): `tsc` clean and production `next build` passes. Every route measured in the harness at 360 light and 412 dark, with data and empty (no overflow, targets >= 44px, text >= 12px, light top), and screenshots compared with the prototype. Not yet on a real phone.
- v2 classic rebuild (Dec 2026, superseded): `npx tsc --noEmit` clean for these files. Not rendered, not run on a device (build and dev server were off limits during the parallel build).
- Earlier redesign (6 Dec 2026, production build, sample data): Take marks Taken and counts one pill off with Undo; Undo restores. **Still to run:** the full layout sweep (360/393, light/dark) of the v2 screens and a real phone.

## Open
- Not yet on a real phone. The deep link and the reminders row are untested on a device. Alarms are scheduled by the reminders module (12-reminders.md).
- `quantity` is assumed to count pills; a medicine entered in strips counts strips.
