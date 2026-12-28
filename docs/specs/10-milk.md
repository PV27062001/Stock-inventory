# 10 · Milk

> New session: read `docs/SPEC.md`, then this file.

## Purpose
Record the daily milk with one tap and know the month's bill.

## Screens
| Route | What it does |
|---|---|
| `/milk` | `PageHeader` (Apps button, "Setup" header button). **Today** answer card: litres (or "Not given yet"), Saved / Not saved in `text-ok` / `text-warn`, and one 56px primary button "Save ¾ L" that saves the usual amount (`settings.defaultLitres`) and ends on `DoneScreen`. **Or choose**: ½ / ¾ / 1 / 1½ (one tap, Undo), **Other** (keypad sheet) and **No milk**. When today's amount differs from the usual, "Make X my usual" writes `defaultLitres` (with Undo). **This month**: litres and amount so far, link "Bill and full month". Then the last 7 days (`MilkWeek`) to fix any day (keypad sheet, 0 = no milk), with "Full month" to `/milk/month` for older days. Last card, hairline rows: "Daily reminder · 7:30 am · Change" (to `/settings/reminders`; "Off" when switched off) and the supplier row (to settings). |
| `/milk?add=default` | Deep link from the reminder: saves today's usual amount once (nothing is written if today already has that amount), shows `DoneScreen`, then `router.replace('/milk')`. Guarded by a ref; `useSearchParams` sits inside `<Suspense>`. |
| `/milk/month` | "Milk bill" (`PageHeader`, Back to `/milk`): month switcher, the bill calculator (`MilkBill`), then the calendar. |
| `/milk/settings` | Price per litre, usual litres (chips ¼–2 or typed), milkman's name and mobile. Back to `/milk`. |

**Bill calculator** (`MilkBill`): total in 36px, litres and days, a price-per-litre box (typing recalculates at once), the line "8.5 L × ₹56 = ₹476", Share bill, Mark paid (ends on `DoneScreen` "₹X paid") or "Not paid?" (Undo).

## Design (v3, Google-app style, 27 Dec 2026)
- SPEC §5 "App look (v3)": light top, soft grey `rounded-3xl bg-card` cards with no border on a white page, pill buttons (one filled main action in the app colour, tonal = soft tint), 40px round icons, sentence-case titles, status as coloured text. The app icon sits in a tint circle in the header. Target: `claude-workspace/SimpleStock/v3-google-style-prototype.html`.
- Home: bill card with a "To pay" chip; the **Today card** with a **milk bottle that fills to the day's
  amount** (`MilkBottle`, `.milk-fill` pours to the new level, no pour under reduced-motion); other
  amounts as grey tiles (selected = tint); a **7-day week strip** (`MilkWeek` in `milk-calendar.tsx`;
  tap a day to edit it) with a 48px "Full month" link to `/milk/month`. Bill: round tonal − / + for the
  price, quick price chips, Share (tonal) and Mark paid (filled).
- **Today card reflects what is saved, not the usual (bug fix, 28 Dec 2026):** the big number, the
  bottle and the state show today's own amount. Once anything is saved for today (incl. "No milk") it
  reads "✓ Saved today" with a Saved tick; only before a save does it show the usual with "Save ¾ L".
  (It used to always show the usual, so after choosing 1 L the card still said "Save ¾" and tapping it
  overwrote the 1 L back to ¾.)

## Rules
- Each day keeps the price it was first saved with, so changing the price never rewrites old
  months. The bill = Σ litres × that day's rate.
- The bill's price box starts on the month's price (the latest day's, else the settings price). Typing
  another price recalculates the total at once; Mark paid and Share use it. "Save ₹x for all of <month>"
  rewrites every day of that month only, with Undo. Hidden once the month is paid.
- The reminder row reads localStorage `reminders-v1` (`milk.on`, `milk.time`) defensively; default 7:30 am, on.
- Calendar days are at least 44px wide at 360px; future days are disabled; today is `text-primary`.
- Litres show as fractions (`litreText` in `src/lib/milk.ts`: 1.5 → "1½").
- The week list is gone; the home screen loads only the current month.

## Data (`src/firebase/apps/household.ts`)
- `users/{uid}/milkSettings/main`: `supplier`, `phone`, `rate`, `defaultLitres` (no change; "make my usual" rewrites `defaultLitres`).
- `users/{uid}/milkEntries/{YYYY-MM-DD}`: `date`, `month`, `litres`, `rate`.
- `users/{uid}/milkPayments/{YYYY-MM}`: `amount`, `paidAt`.

## Verify
- v3 restyle (27 Dec 2026): `tsc` clean and production `next build` passes. Every route measured in the harness at 360 light and 412 dark, with data and empty (no overflow, targets >= 44px, text >= 12px, light top), and screenshots compared with the prototype. Not yet on a real phone.
- Still to run by hand: `tsc` only. **To run:** save usual (tick screen, Undo), preset and Other, make-usual, calendar day edit, `/milk?add=default` once and twice, bill price edit, Mark paid, 360/393 px, light/dark, a real phone.

## Open
- One milkman per account. Morning and evening deliveries are not separate.
- Not yet on a real phone.
