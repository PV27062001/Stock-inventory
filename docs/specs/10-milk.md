# 10 · Milk

> New session: read `docs/SPEC.md`, then this file. Task: …

## Purpose
Record the daily milk with one tap and know the month's bill.

## Screens
| Route | What it does |
|---|---|
| `/milk` | App home (`ModuleHeader`: Apps, Settings). **First, the month's bill** (`MilkBill`, so it is easy to read): total in 44px, litres and days, a Paid / To pay badge, the **price per litre in a box**, the sum ("8.5 L × ₹56 = ₹476"), Share bill, Mark paid / Not paid?, and "Full month calendar ›". Then **today**: a card with the day's litres and a Saved / Due badge; four 80px buttons ½ 1 1½ 2 L (one tap saves with Undo; the usual amount is marked), **Other** (keypad sheet) and **No milk**. **This week**: the six days before today; tapping one selects it for the big buttons. Supplier row → settings. |
| `/milk/month` | Full month (`PageHeader`, Back to `/milk`): month switcher, the same bill card first, then the calendar; tapping a day opens the keypad sheet with ½–2 L presets (0 = no milk), saved with Undo. |
| `/milk/settings` | Price per litre, usual litres (chips ¼–2 or typed), milkman's name and mobile. Back to `/milk`. |

## Design (Dec 2026 redesign for older users)
- Header and bottom bar unchanged (`ModuleHeader` / `PageHeader`, app font). Inside: today first, the main task in one tap, text 18px, key numbers 32–44px, every target ≥ 56px (main actions 64–80px), every button with an icon, English and Tamil (`Bi`).
- Status is a `StatusBadge`: tint + icon + both languages (✓ Saved · சேமித்தது, ⏰ Due · நிலுவை). Colours `--ok` / `--warn`.
- Every change shows `useUndo`'s bar (6 s, 56px Undo) instead of asking "Are you sure?" first.
- Numbers are entered on the shared bottom-sheet keypad (`NumberDialog` / `Keypad`), never the phone keyboard.

## Rules
- Each day keeps the price it was first saved with, so changing the price never rewrites old
  months. The bill = Σ litres × that day's rate.
- The bill's price box starts on the month's price (the latest day's, else the settings price). Typing
  another price recalculates the total at once (litres × price); Mark paid and Share use it. "Save ₹x for
  all of <month>" rewrites every day of that month only, with Undo. Hidden once the month is paid.
- Calendar days are at least 44px wide at 360px (no gaps, 8px card padding).
- Litres show as fractions (`litreText` in `src/lib/milk.ts`: 1.5 → "1½").
- The week list can reach into last month, so the home screen loads both months when needed.

## Data (`src/firebase/apps/household.ts`)
- `users/{uid}/milkSettings/main`: `supplier`, `phone`, `rate`, `defaultLitres`.
- `users/{uid}/milkEntries/{YYYY-MM-DD}`: `date`, `month`, `litres`, `rate`.
- `users/{uid}/milkPayments/{YYYY-MM}`: `amount`, `paidAt`.

## Verify
- Redesign (6 Dec 2026, production build, headless Chrome, sample data): opens on today with Due; one tap on 1 L saves with Saved + Undo; Undo restores; Other opens the keypad sheet at the bottom, 2.5 → "2½ L"; a week day selects it; Full month shows calendar and bill, Mark paid shows Paid + Undo, a calendar day opens the keypad with presets. All passed.
- Layout sweep: only 14 of 60 screen checks ran before the PC ran out of memory (360px, light). Two faults found and fixed in 03476d2 (Milk "usual" label was 12px; Bills' Pay button overflowed the card at 360px). **Still to run:** the full sweep (360/393, light/dark, every screen and sheet) and a real phone.

## Open
- One milkman per account. Morning and evening deliveries are not separate.
- Not yet on a real phone.
