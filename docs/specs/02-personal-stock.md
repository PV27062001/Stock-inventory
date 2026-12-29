# 02 · Stock (module id `personal`)

> New session: read `docs/SPEC.md`, then this file (and `03-scanner-and-lookup.md` for scanning).
> Task: …

## Purpose
The family's home stock of groceries and medicines: what is at home, what is running low, what
expires, and medicine reminders.

## Screens
| Route | What it does |
|---|---|
| `/inventory` | Stock home (`ModuleHeader`: Apps top-left, Settings top-right): a "N items running low" answer card, search, category chips, then every item in one grey list card (v3: letter avatar, Tamil name, status as coloured text, round − / + stepper with a tinted +). A quantity change or delete shows an Undo bar; a 56px Add button sits bottom-right. No bottom nav. Rates and power news moved to Gold & Power (`/gold-power`, spec 04). |
| `/add-item` | Add or edit an item. `?id=` edits an existing one. |
| `/add` | Receipt scan: photo of a bill, read by AI (Genkit + Gemini 2.5 Flash), items added from it. |
| `/alerts` | **"To buy"** — only items at or below their low-stock threshold. (28 Dec 2026: it used to also list today's medicine reminders, and `AlertProvider` fired a browser notification for every medicine time whenever inventory changed — so Buy in Stock popped a "take your dose" notice. `useAlerts` is now low-stock only, `AlertProvider` is a pass-through, and reminders stay native, see spec 12.) |

## Add / edit item (`src/app/(app)/add-item/page.tsx`)
- Grocery is selected by default; Medicine is one tap. A large Scan button is first (see 03).
- First view: name and quantity (plus unit for groceries, dosage for medicines). Medicine reminder
  times stay visible.
- Expiry and low-stock threshold are under **More details**, which opens automatically when
  editing an item that has either.
- **Play Store release variant (29 Dec 2026, `release/playstore`):** to keep the first submission's
  permissions and Data Safety simple, the two file/gallery touch-points are removed here — the item
  **image upload** (Firebase Storage) and **"Barcode from a photo"** (gallery picker). The **live
  camera barcode scan is kept** (CAMERA only, nothing stored), plus "type the number". So the app
  reads no gallery/files and stores no images. The full-featured version stays on
  `feature/full-with-file-access` to fold back after launch.
- **Save & scan next** saves, clears the form and reopens the scanner.
- Scanning a pack already in stock opens it with quantity +1, so it is never duplicated.
- The barcode is saved on groceries and medicines, and also into the family barcode list.
- Name suggestions: Tamil Nadu grocery list (`src/lib/grocery-list.ts`) for groceries, Indian
  medicine names for medicines (see 03).

## Data
- Firestore `inventory`, one document per item, `userId` = owner. Fields include `name`,
  `quantity`, `category` (`Grocery` | `Medicine`), `unit`, `barcode`, `expiryDate`,
  `lowStockThreshold`, `imageUrl`, `dosage`, `dailyAlert`, `reminderTimes`. Types: `src/types/index.ts`.
- Hooks: `src/firebase/firestore/use-inventory.ts` (add refreshes the list; update and delete are
  optimistic), `src/hooks/use-alerts.ts`.

## Rules
- Follow SPEC §5. Number fields use the number pad.
- **Barcode from a photo** (27 Dec 2026): under Scan on Add item. Tapping it first asks "Allow access
  to your photos?" (Not now / Allow); Allow opens the phone's picker (gallery or files, `input
  type=file accept=image/*`), and `decodeBarcodeFromImage` (barcode-scanner.tsx, ZXing, EAN/UPC,
  upright then turned a quarter) reads it and continues exactly like a scan. No barcode found → a
  clear message and the "type the number" field.
- `Medicine` items are also the Medicines app's list (09). Since 27 Dec 2026 Medicines has its own
  simple 4-step add/edit (`/medicines/add`, spec 09) instead of re-using this form, which still
  handles medicines added from Stock. Taking a dose lowers `quantity` by the tablets each time
  (`doseAmount`: ½, 1 or 2).
- Routes `/inventory`, `/add-item`, `/add` and `/alerts` belong to Stock (`personal`) in
  `src/modules/module-paths.ts`. After saving on `/add` or tapping an alert, go to `/inventory`,
  not `/` (which now opens the start app).
- A save that fails says so and keeps the form filled.

## Verify
- Harness covers grocery and medicine, new and edit, More details, Save & scan next, existing item
  +1, every scanner result, and light/dark layout (last run: 34 of 36 checks passed; the 2 fails
  are the 24px reminder switch, enlarged to 44px on 19 Nov 2026).

## Open
- Receipt scan (`/add`) and the voice assistant (`src/ai/flows/voice-inventory-assistant.ts`,
  which still returns mock data) were not reviewed in this round.
- The reminder switch is now 44px tall (the shared `Switch` was enlarged, which also affects
  Settings and Receipt scan).
