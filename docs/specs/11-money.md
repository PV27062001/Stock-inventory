# 11 · Money (bills, income and spending)

> New session: read `docs/SPEC.md`, then this file. Task: …

## Purpose
Know what came in, what went out and which bills are still to pay this month.

## Screens
| Route | What it does |
|---|---|
| `/money` | `ModuleHeader`. Month switcher; **month answer card** (balance, then Came in and Went out, with today's spend); a 56px primary **Spending** and a secondary **Income** button; the **calendar** card (each day: spent, short like ₹1.2k, a small green + when money came in, today underlined); a Bills row (small `text-warn` "n to pay" or `text-ok` "All paid"); the month's entries as a hairline list with delete. **Tapping a day** opens `DaySheet`: that day's entries, change amount (keypad) and delete, both with Undo, and Spent / Came in buttons for that day. After adding, and after delete, an Undo bar. |
| `/money/bills` | `ModuleHeader` with "Add". Month switcher; answer card with the amount left (or All paid); hairline list, unpaid first: name, Tamil, due date as small text (`text-warn` when due or late, `text-ok` when paid), amount, and a 48px **Pay** (keypad sheet with the usual amount; opens `DoneScreen`, plus Undo). A paid bill offers "Not paid?" (with Undo). Tap a bill to edit it. |
| `/money/add?type=income\|expense` | Two steps. **Step 1**: Spent / Came in switch (neutral, selected is a plain secondary fill), amount on the keypad with quick amounts, Next. **Step 2**: back button with the amount, date chips Today / Yesterday (or another date), and a hairline list of categories (English, Tamil); **tapping a row saves** and returns to `/money` with Undo. Optional note. From a calendar day (`?date=`), that day; from a past month, its last day. |
| `/money/bill?id=` | Add or edit a bill: which bill (chips), optional name, usual amount, due day (1-31). Edit has "Delete" in the top bar; past payments stay. |

## Design (v3, Google-app style, 27 Dec 2026)
- SPEC §5 "App look (v3)": light top, soft grey `rounded-3xl bg-card` cards with no border on a white page, pill buttons (one filled main action in the app colour, tonal = soft tint), 40px round icons, sentence-case titles, status as coloured text. The app icon sits in a tint circle in the header. Target: `claude-workspace/SimpleStock/v3-google-style-prototype.html`.
- Month card with Came in (text-ok) and Left in nested white boxes; Spent (filled) and Came in (tonal); bills as one grey list with round icons (late = red, paid = tick) and a small filled Pay; Add: outlined Spent / Came in switch (selected = tint), keypad, grey category tiles.

## Rules
- Spent = spending entries + bills paid that month.
- A due day past the month's end moves to its last day (31 → 30 Nov).

## Data (`src/firebase/apps/household.ts`)
- `users/{uid}/bills/{id}`: `name`, `category`, `amount`, `dueDay`.
- `users/{uid}/billPayments/{billId}_{YYYY-MM}`: `billId`, `month`, `amount`, `paidAt`.
- `updateMoneyEntry` changes an entry's amount, category or note (merge).
- `addMoneyEntry` returns the new id (used for Undo); the add screen hands it to `/money` in `sessionStorage` (`money-added`, `src/lib/money.ts`).
- `users/{uid}/moneyEntries/{id}`: `type` (`income`/`expense`), `amount`, `category`, `note`,
  `date`, `month`.

## Verify
- v3 restyle (27 Dec 2026): `tsc` clean and production `next build` passes. Every route measured in the harness at 360 light and 412 dark, with data and empty (no overflow, targets >= 44px, text >= 12px, light top), and screenshots compared with the prototype. Not yet on a real phone.
- v2 classic rebuild (Dec 2026, superseded): `npx tsc --noEmit` clean for these files. Not rendered or run (build and dev server were off limits during the parallel build). **Still to run:** add, Undo after add and delete, Pay with `DoneScreen`, calendar, 360/393 light/dark sweep, and a real phone.
- Earlier redesign (6 Dec 2026, sample data): add, delete + Undo, and Pay + Undo passed on the old layout.

## Open
- A bill added mid-month also shows as unpaid in earlier months.
- Not yet on a real phone.

## Fast (27 Dec 2026)
- Owner: pressing things felt like "lazy loading". Every Money screen re-read everything on each open
  and month switch, showing a loading screen, and delete / change / pay waited for the internet.
- `src/lib/money-store.ts` keeps each month's entries, the bills and that month's payments in memory
  and on the phone (`money-cache-v1`, last 8 months). `useMoneyMonth` shows the kept month at once and
  refreshes quietly; the month before is fetched in advance; a loading screen appears only the very
  first time a month is opened on the phone.
- Changes are applied to the store first (instant) and then saved: add (`addMoneyEntryNow` makes the id
  on the phone, so Add returns at once), delete, change amount, pay / not paid, and every Undo. A change
  whose save is still running is re-applied on top of any refresh (`changeMonth(…, saving)` with
  apply-twice-safe helpers `withEntry`, `withoutEntry`, `withAmount`, `withPayment`); a failed save
  puts the screen back and says so.
- Money prefetches `/money/add`, `/money/bills` and `/money/bill`. Screens fade in faster app-wide
  (0.18 s fade, 0.28 s lift).
- Measured in the harness with every save slowed to 0.8 s: Money → Bills 28 ms and back 50 ms with no
  loading screen; delete 8 ms; add and return 24 ms; pay tick 1 ms (first open with nothing kept ~0.5 s).

## Review fixes (27 Dec 2026)
- A change to a month never opened (an entry added with another month's date) is not stored as a
  made-up month with no bills; it waits and is applied when that month is read.
- A change stays on top of reads until a read that started after its save finished
  (`Change.settled`), so a read already on its way can't undo it.
- Adding, changing or deleting a bill re-reads every kept month (`refreshMonths`).
- `updateMoneyEntry` uses `updateDoc`: changing a deleted entry fails instead of recreating it.
- Sign-out clears the months in memory too (`clearMoneyStore`); a read still on its way for the old
  account is dropped (`generation`).
