# 09 · Medicines

> New session: read `docs/SPEC.md`, then this file (and `02-personal-stock.md`, which owns the
> medicine items). Task: …

## Purpose
Help the parents take the right medicine at the right time and never run out.

## Screens
| Route | What it does |
|---|---|
| `/medicines` | App home (`ModuleHeader`: Apps, "Add", Settings). Today's date and "n/m taken" with a progress bar; a refill warning card; an "All taken" card. **One card per dose**, sorted by time: part of day + time in both languages (Morning 9:00 am · காலை), the name (22px), and a badge Taken / Due now / Later. A dose due now (from 30 min before its time, or a dose with no time) gets a full-width 64px **Take**; a later dose a quieter "Take now"; a taken dose shows the time and "Not taken?". **All medicines & refills** opens the list (pills left, days left, refill) in place. |
| `/medicines/add` | The Personal add/edit form (02) re-exported: medicine selected, scanner and medicine-name suggestions, returns to `/medicines`. `?id=` edits. |

## Design (Dec 2026 redesign for older users)
- Header and bottom bar unchanged (`ModuleHeader` / `PageHeader`, app font). Inside: today first, the main task in one tap, text 18px, key numbers 32–44px, every target ≥ 56px (main actions 64–80px), every button with an icon, English and Tamil (`Bi`).
- Status is a `StatusBadge`: tint + icon + both languages (✓ Saved · சேமித்தது, ⏰ Due · நிலுவை). Colours `--ok` / `--warn`.
- Every change shows `useUndo`'s bar (6 s, 56px Undo) instead of asking "Are you sure?" first.
- Numbers are entered on the shared bottom-sheet keypad (`NumberDialog` / `Keypad`), never the phone keyboard.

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
- Harness checks (19 Nov 2026, results pending, update when the run finishes): Take lowers the pill count by one and shows "1 of 4"; undo restores it;
  a 3-pill medicine shows "3 days · refill"; empty and filled states at 360/393 px, light/dark,
  every tap target ≥ 44px.

## Open
- Not yet on a real phone. Reminders are still the existing once-a-day web notification; real
  scheduled alarms need native notifications (planned, see PLATFORM-ARCHITECTURE.md §4).
- `quantity` is assumed to count pills; a medicine entered in strips counts strips.
