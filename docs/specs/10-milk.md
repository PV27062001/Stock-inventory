# 10 · Milk

> New session: read `docs/SPEC.md`, then this file. Task: …

## Purpose
Record the daily milk with one tap and know the month's bill.

## Screens
| Route | What it does |
|---|---|
| `/milk` | App home (`ModuleHeader`: Apps, Settings). Opens on **today**: a card with the day's litres (44px), amount and supplier, and a Saved / Due badge. **How much today?**: four 80px buttons ½ 1 1½ 2 L (one tap saves and shows Undo; the usual amount is marked), **Other** (keypad sheet) and **No milk**. Month tiles (litres, To pay / Paid) link to the full month. **This week**: the six days before today; tapping one selects it for the big buttons ("Back to today" returns). Links: Full month & bill, the supplier (settings). |
| `/milk/month` | Full month (`PageHeader`, Back to `/milk`): month switcher, the bill (days, litres, amount, Paid / To pay badge), **Share bill** (WhatsApp) and **Mark paid** / Not paid?, and the calendar; tapping a day opens the keypad sheet with ½–2 L presets (0 = no milk). |
| `/milk/settings` | Price per litre, usual litres (chips ¼–2 or typed), milkman's name and mobile. Back to `/milk`. |

## Design (Dec 2026 redesign for older users)
- Header and bottom bar unchanged (`ModuleHeader` / `PageHeader`, app font). Inside: today first, the main task in one tap, text 18px, key numbers 32–44px, every target ≥ 56px (main actions 64–80px), every button with an icon, English and Tamil (`Bi`).
- Status is a `StatusBadge`: tint + icon + both languages (✓ Saved · சேமித்தது, ⏰ Due · நிலுவை). Colours `--ok` / `--warn`.
- Every change shows `useUndo`'s bar (6 s, 56px Undo) instead of asking "Are you sure?" first.
- Numbers are entered on the shared bottom-sheet keypad (`NumberDialog` / `Keypad`), never the phone keyboard.

## Rules
- Each day keeps the price it was first saved with, so changing the price never rewrites old
  months. The bill = Σ litres × that day's rate.
- Calendar days are at least 44px wide at 360px (no gaps, 8px card padding).
- Litres show as fractions (`litreText` in `src/lib/milk.ts`: 1.5 → "1½").
- The week list can reach into last month, so the home screen loads both months when needed.

## Data (`src/firebase/apps/household.ts`)
- `users/{uid}/milkSettings/main`: `supplier`, `phone`, `rate`, `defaultLitres`.
- `users/{uid}/milkEntries/{YYYY-MM-DD}`: `date`, `month`, `litres`, `rate`.
- `users/{uid}/milkPayments/{YYYY-MM}`: `amount`, `paidAt`.

## Verify
- Harness checks (19 Nov 2026, results pending, update when the run finishes): setup → opens on
  today ("Not entered yet") → tap "2" saves 2 L at the new price → Other amount 2.5 L → pick the
  1st in the calendar → tap "½" saves 0.5 L for that day → Mark as paid saves ₹144; empty and
  filled states at 360/393 px, light/dark.

## Open
- One milkman per account. Morning and evening deliveries are not separate.
- Not yet on a real phone.
