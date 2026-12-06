# 11 · Money (bills, income and spending)

> New session: read `docs/SPEC.md`, then this file. Task: …

## Purpose
Know what came in, what went out and which bills are still to pay this month.

## Screens
| Route | What it does |
|---|---|
| `/money` | Month tab (`ModuleHeader`: Apps, Settings). Month switcher; tiles **Spent today** (or Came in, for a past month) and **Spent in <month>**; a line "Came in ₹… · Left ₹…" (or "Over by"); an 80px **Add spending** and a 56px **Add income**; the **calendar** (each day: what was spent, short like ₹1.2k, and a green dot when money came in); the Bills row; the month's entries. **Tapping a day** opens its sheet (`DaySheet`): that day's entries with ✎ change amount (keypad) and 🗑 delete, both with Undo, and Spent / Came in buttons that add for that day. After adding, the Undo bar says what was saved. |
| `/money/bills` | Bills tab (`ModuleHeader` with "Add"). Month switcher; "<month> bills", paid so far, and the amount left (or All paid). One card per bill, unpaid first: category icon, name, Tamil, due date ("Was due" in red when late), amount, a badge Due / Late / Paid, and **Pay** (keypad sheet with the usual amount, saves as Paid with Undo). A paid bill offers "Not paid?" (with Undo). Tap a bill to edit it. |
| `/money/add?type=income\|expense` | Two steps. **Step 1**: Spent / Came in switch, the amount on the on-screen keypad with quick amounts (₹50–500 spent, ₹500–10,000 came in), Next. **Step 2**: "← ₹250" back, date chips Today / Yesterday (or another date below), and a 3-column grid of category tiles (icon, English, Tamil); **tapping a tile saves** and returns to `/money` with Undo. Optional note behind "Add a note". Started from a calendar day (`?date=`), the date is that day; from a past month, that month's last day. |
| `/money/bill?id=` | Add or edit a bill: which bill (chips: EB, water, gas, rent, school fees, chit fund…), optional name, usual amount, due day (1–31). Edit has a red "Delete" in the top bar; past payments stay. |

## Design (Dec 2026 redesign for older users)
- Header and bottom bar unchanged (`ModuleHeader` / `PageHeader`, app font). Inside: today first, the main task in one tap, text 18px, key numbers 32–44px, every target ≥ 56px (main actions 64–80px), every button with an icon, English and Tamil (`Bi`).
- Status is a `StatusBadge`: tint + icon + both languages (✓ Saved · சேமித்தது, ⏰ Due · நிலுவை). Colours `--ok` / `--warn`.
- Every change shows `useUndo`'s bar (6 s, 56px Undo) instead of asking "Are you sure?" first.
- Numbers are entered on the shared bottom-sheet keypad (`NumberDialog` / `Keypad`), never the phone keyboard.
- Category names, Tamil names and icons: `src/lib/household-labels.ts` (the English name is what is stored).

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
- Redesign (6 Dec 2026, production build, headless Chrome, sample data): home shows Spent today, the month, the balance line and an 80px Add spending; Add: Next disabled until an amount, keypad ₹250, step 2 tiles with Tamil, tapping Groceries saves and Money shows "₹250 Groceries saved" with Undo; Undo removes it; delete + Undo restores; Bills: Pay opens the keypad with ₹299, paying lowers "left" (₹1,454 → ₹1,155) with Undo, Undo restores. All passed.
- Layout sweep: only 14 of 60 screen checks ran before the PC ran out of memory (360px, light). Two faults found and fixed in 03476d2 (Milk "usual" label was 12px; Bills' Pay button overflowed the card at 360px). **Still to run:** the full sweep (360/393, light/dark, every screen and sheet) and a real phone.

## Open
- A bill added mid-month also shows as unpaid in earlier months.
- Not yet on a real phone.
