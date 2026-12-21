# Sri Amman app — system spec

The single spec that connects every module. Each module has its own spec in `docs/specs/`. A new
session reads this file first, then only the module spec it is working on.

This repo is **public**: no secrets, keys or family data in any file. `ARCHITECTURE.md` and
`README.md` describe an older version; when they disagree, these specs win.

## 1. Starting a new session

Paste this, with the module filled in:

> Read `docs/SPEC.md` and `docs/specs/<module>.md` in `E:\Git Repos\GIT_All\SimpleStock`.
> Follow the design rules (SPEC §5), keep the specs current (SPEC §8) and the proof rules (SPEC §9). Task: <what you want>.

| Module spec | Covers |
|---|---|
| [01-app-shell](specs/01-app-shell.md) | Layout, sign-in, Apps launcher, module registry, start screen, settings, theme, language, system bars, bottom nav, banners, notifications |
| [02-personal-stock](specs/02-personal-stock.md) | Personal home stock: list, add/edit groceries and medicines, alerts, reminders, receipt scan |
| [03-scanner-and-lookup](specs/03-scanner-and-lookup.md) | Barcode scanning (native and web), product name lookup, family barcode list, medicine names |
| [04-rates-and-news](specs/04-rates-and-news.md) | Gold and silver rates, power shutdown news |
| [05-ledger-customers](specs/05-ledger-customers.md) | Ledger home, customer book, customer detail, add/edit customer, photos, search |
| [06-ledger-inventory](specs/06-ledger-inventory.md) | Shop's rentable items |
| [07-rentals-and-bills](specs/07-rentals-and-bills.md) | Rentals, payments, bills (feature flag, currently off) |
| [08-android-app](specs/08-android-app.md) | Capacitor shell, launch splash, native plugins, APK build and release |
| [09-medicines](specs/09-medicines.md) | Today's doses, pills left, refills (uses the medicines in Personal stock) |
| [10-milk](specs/10-milk.md) | Daily milk, month calendar, milk bill and payment |
| [11-money](specs/11-money.md) | Monthly bills, income and spending, month balance |

## 2. Product

A family app for a small Tamil Nadu shop (Sri Amman), used mostly by the owner's parents on Android
phones. It is a set of **apps (modules) in one launcher**: the Apps screen (`/apps`) shows each one
as a big icon, Play Store style, and the user picks which one opens first. Today there are five:

- **Personal** (blue): the family's home stock of groceries and medicines, with alerts, plus gold
  and silver rates and power shutdown news.
- **Medicines** (rose, `/medicines`): today's doses with a Taken button, pills and days left,
  refills. It uses the `Medicine` items of Personal stock, so medicines are entered once.
- **Milk** (teal, `/milk`): one tap for today's milk, a month calendar, the month bill.
- **Money** (purple, `/money`): monthly bills, income and spending, the month's balance.
- **Ledger** (green, routes under `/kirayabook`): the shop's customer book and rentable items.
  Rentals and bills exist behind a flag that is currently off.

More apps (Diet next) are added one at a time through the module registry (§5 Navigation). Multi-family accounts are a proposal only
([PLATFORM-ARCHITECTURE.md](PLATFORM-ARCHITECTURE.md)), not built.

**The main users can type numbers but not letters.** Prefer the number pad, scanning and tapping;
text entry is the fallback. English and Tamil are both supported.

## 3. How the pieces connect

```
Android phone ── Capacitor shell (APK) ──loads──▶ live site on Vercel (Next.js 15, React 19)
      │  native plugins: SystemBars, NativeBarcode          │
      └────────── window.Capacitor bridge ◀─────────────────┤
                                                            ├─▶ Firebase Auth (Google sign-in)
                                                            ├─▶ Firestore (all app data, photos inside documents)
                                                            ├─▶ /api/product-lookup ─▶ Scanbot, Open Food Facts, UPCitemdb
                                                            ├─▶ /api/metal-rates   ─▶ GoodReturns, gold-api.com, er-api
                                                            ├─▶ /api/shutdown-news ─▶ Google News RSS
                                                            └─▶ /api/power-cuts    ─▶ TNPDCL planned-outage page (code read in the browser)
```

- The APK always loads `https://amman-samiyana-kadai.vercel.app`, so **web changes reach phones on
  the next app launch**. Only native changes need a new APK.
- **Production is deployed manually** by the owner. Pushes to `feature/mobile-app-change` create
  Vercel **Preview** deployments, which fail because Preview has no environment
  variables (`auth/invalid-api-key`). A failed Preview is expected and harmless.
- `src/lib/native.ts` is the only place web code talks to native plugins; every helper falls back
  to a web behaviour in a normal browser.
- Module colour and the phone's system bars are set from the route (`SystemBarsSync`).

## 4. Shared data

| Collection | Owner | Used by |
|---|---|---|
| `inventory` | per user (`userId`) | 02 personal stock |
| `users/{uid}/…` | per user | 02 receipt-scanned items; 09 `medicineDoses`; 10 `milkSettings`, `milkEntries`, `milkPayments`; 11 `bills`, `billPayments`, `moneyEntries` |
| `barcodes/{code}` | shared by allowed accounts | 03 family barcode list |
| `kirayabook_customers` | shared | 05, 07 |
| `kirayabook_inventory` | shared | 06, 07 |
| `kirayabook_rentals` | shared | 07 |

- Medicines, Milk and Money keep their data under `users/{uid}/…`, which the existing rule
  already limits to that account, so they needed no rules change. Each family account sees only
  its own Milk and Money; they are not shared between the parents' accounts.
- Everything else is denied in `firestore.rules`. The rules have no deploy config, so publish
  them by hand in the Firebase Console after every change.
- Photos are compressed JPEG **data URLs stored inside documents** (1 MiB document limit). They
  cannot be opened as links; show them with `PhotoViewer`.
- Only allowed Google accounts can use the app. The list lives in three places that must match:
  `SRIAMMAN_ALLOWED_EMAILS` (Vercel), `firestore.rules` and `storage.rules`.
- **Risk:** `isEmailAllowed` lets everyone in when `SRIAMMAN_ALLOWED_EMAILS` is empty. That is a
  client-side gate only; Firestore rules still block data, but screens would open.

## 5. Design rules (every module, every screen)

### Colour and theme
- Use only theme tokens from `globals.css` (`background`, `card`, `foreground`, `primary`, `muted`,
  `border`, `destructive`, `ok`, `warn`, `brand-green`, `brand-amber`). No raw hex colours in new code.
- Status text uses `ok` (done, paid) and `warn` (due, running out); both pass 4.5:1 in light and
  dark. `brand-amber` is too light for text on white.
- Each app has a colour token `--module-<id>`; `--app-bar` is the current app's colour (blue
  Personal, rose Medicines, teal Milk, purple Money, green Ledger, from `data-module`; ink on the
  Apps launcher (`data-module="home"`, `--module-home`); blue on Settings). Every app colour must be
  dark enough for white status-bar icons, in both themes.
- Icons on cards use `--icon-<id>`: the app colour in light, a lighter one in dark, so they stay
  readable on dark cards.
- Dark mode must work on every screen. Check new work in light and dark.

### Navigation (three levels, the same in every app)
1. **Apps launcher** `/apps`: every app as an icon tile (64px icon, English and Tamil name, the
   whole tile at least 96px, never cut-off text), a star on the app that opens first, and an
   "Opens first: … Change" row that goes to Settings → Start screen. Top bar: Settings only.
2. **App main screens** (an app's home and each of its bottom-nav tabs): `ModuleHeader`, with
   **Apps** at the top-left (back to the launcher) and **Settings** last at the top-right.
3. **Inner screens** (forms, details, Settings): `PageHeader` with **Back** at the top-left.

- `/` is only an entry point: it opens the start app chosen in Settings, else the launcher.
- **Never hard-code a module list.** `src/modules/registry.ts` (name, Tamil name, icon, colour,
  home, bottom tabs) and `src/modules/module-paths.ts` (which routes belong to which app) feed the
  launcher, Settings, the bottom nav, the start page and the module colour. Adding an app is one
  registry entry, its route prefixes, and a `--module-<id>` colour plus a `data-module` rule in
  `globals.css`.
- Only real apps get a tile; there are no "coming soon" tiles.
- The Android back key is browser history back; it exits the app from the first screen.

### App look (Medicines, Milk, Money and every new app)
- Built from `src/components/apps/shared.tsx` only: a coloured `Hero` card with the one number
  that matters, `Section` titles, `ListGroup` rows in one rounded card with hairline dividers,
  `IconBadge`, `StatTile`, `EmptyState`, pill buttons (`pill()`), choice chips (`chip()`), filled
  fields (`fieldClass`), and `NumberDialog` for numbers.
- Inside these apps `--primary` is the app's own colour (lighter in dark mode), so buttons and
  selections match the top bar.
- Rounded 24–28px surfaces, soft shadows, tabular figures for money and amounts. No bordered boxes
  stacked one after another.

### Top of every screen
- Every screen has a solid `--app-bar` top bar joined to the status bar. The status icons are
  always white and never flip. Never add a white top bar or sample on-screen colours.
- Only two headers exist, both in shared components. Never hand-write a `<header>` on a page.
  - **App main screens** (each app's home and every bottom-nav tab) use `ModuleHeader`, a thin
    wrapper of `PageHeader` with Apps at the top-left and **Settings** at the top-right. Switching
    tabs must never change the header's size. There is no Ledger/Personal switch any more;
    switching apps goes through Apps.
  - **The launcher** uses `PageHeader nav="none" settings`.
  - **Every other screen** uses `PageHeader` (`src/components/ui/page-header.tsx`). Row 1 has
    **Back** at the top-left and the screen's own buttons at the right. Row 2 is the title, so long
    names and several buttons always fit. Filter chips go inside it as `children`. The
    whole header is sticky, so Back never scrolls away. `header.sticky` re-points the theme tokens
    so everything inside renders white on the bar.
- Top-bar buttons (the parents must be able to find and read them):
  - Always use `HeaderButton`, `BackButton`, `AppsButton` or `SettingsButton` (or `headerButtonClass()` for a
    label element). Never use a ghost icon button, a text link or a hidden menu on the bar.
  - Each button is 48px tall, has a 24px icon **and a word** ("Back", "Settings", "Edit", "Add",
    "Print", "Share"), and is white with a visible outline. Delete uses `danger`: solid white with
    red text.
  - Words stay short so every button fits at 360px. Use "Add", not "Add new customer".
  - Back is always top-left and labelled "Back" (‹ chevron). It goes to `backHref` when the
    screen has a fixed parent, otherwise one page back, or home when there is no history.
  - Apps (grid icon) is top-left on the app main screens only, where there is no Back.
  - Settings is always the last button at the top-right of the launcher and the app main screens,
    and nowhere else.
    Logout lives inside Settings, not in a menu.

### Starting the app
- The APK (1.6+) keeps its splash up until the page has painted its first screen
  (`SystemBarsSync` calls `setNativePageReady()`), at most 8 s, so the empty WebView (black) never
  shows. Until a page has painted, the WebView shows the page colour from the last visit.
- A screen that is waiting (sign-in check, redirect to login, loading) shows `BrandLoader`, never a
  blank page.

### Bottom of every screen
- The phone's navigation-bar colour is read only from `#app-bottom-nav`. A page's own fixed
  elements (such as the A–Z index on Customers) must never decide it.
- Content leaves room for the bottom nav and the gesture area.

### Layout
- The layout wrapper uses `overflow-x-clip`, never `overflow-x-hidden`, which silently disables
  every sticky header.
- Phone width first (360–393px), 16px side gutters, no horizontal scroll, safe-area insets on
  full-screen layers.

### Touch, input and feedback
- Tap targets are at least 44×44px; primary actions are full-width 48–56px buttons.
- Anything that looks tappable does something. A photo opens in `PhotoViewer`.
- Searches people use open the number pad (`NumberSearch`, with an ABC switch). Number fields use
  `inputMode="numeric"`. Optional fields sit under "More details".
- Every failure says what happened and what to do next. Never fail silently.
- Loading shows inside the page under its header, so the header and nav never disappear.

## 6. Environment variables (Vercel)

`SRIAMMAN_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID`, `_STORAGE_BUCKET`,
`_MESSAGING_SENDER_ID`, `_APP_ID`; `SRIAMMAN_ALLOWED_EMAILS`; `SRIAMMAN_ENABLE_RENTALS`;
`SRIAMMAN_SHOP_NAME`, `_NAME_TA`, `_TAGLINE`, `_TAGLINE_TA`, `_PHONE`, `_ADDRESS`.

These are inlined at build time. A missing Firebase key fails the Vercel build with
`auth/invalid-api-key` while pre-rendering. The receipt scan (Genkit + Gemini) also needs a Google
AI key on the server. Whenever code reads a new variable, add it in Vercel too.

## 7. Build, deploy and release

- `npm run build` must pass after every code change, before the work is called done.
- Web: commit and push to `feature/mobile-app-change` (Preview fails, as expected), then the owner
  deploys production manually.
- **Before a manual production deploy**, the folder must be clean: `git status` shows nothing, and
  `grep -r "zzuser\|zzmock\|zz-audit" src` finds nothing. A manual deploy uploads whatever is in the
  folder, so test code present at that moment goes live.
- After deploying, check the live site (for example `/api/product-lookup?code=8901063029286`).
- Android: see [08-android-app](specs/08-android-app.md).

## 8. Keeping the specs current

Every change updates the specs in the same commit as the code:
- the module spec: new or changed screens, behaviour, files, data fields, verify steps, open items;
- this file: anything shared (data, design rules, environment variables, deploy steps, open items).

Mark a fixed open item as done by removing it, and add newly found problems. A change is not done
while a spec still describes the old behaviour.

## 9. How changes are proven

Follow the `prove-the-fix` skill for any UI, layout or mobile bug.

1. Treat a report as a class: list every affected route and state (loading, empty, error,
   scrolled, light and dark).
2. Fix the root in one shared place (component, token or rule), not page by page.
3. Measure with a temporary harness (a `/zz-audit` route, auth bypass, mocked data, headless Chrome
   at 393×852). Print a table. A screen that was not measured counts as a failure.
4. **The harness never runs in the main working folder.** Use a separate git worktree in a scratch
   folder. Test code in the main folder was committed and pushed twice ("changes", "changes bug"),
   which put a login bypass on GitHub, and once on the live site.
5. Afterwards `grep -r "zzuser\|zzmock\|zz-audit" src` must find nothing, and the real
   `npm run build` must pass.
6. Report what was proven and what was not. A simulated test is not a real phone.

## 10. Open items (19 Nov 2026)

- **Production currently contains test code** (`zzuser`, `zzmock`: login bypass) from a manual
  deploy made while a test harness was applied. Redeploy production from a clean folder.
- Not yet proven on a real phone: the number pad, the photo viewer, the top-bar buttons, the Apps
  launcher, the start screen choice, the back key from the launcher, the Medicines / Milk / Money
  screens, and APK 1.6's launch splash (no emulator image is installed, so native code is
  untested until it runs on the phone).
- APK 1.6 (build 7) is built in `deploy/` but not yet shared; `app-version.json` `latestBuild`
  stays at 2 until it is. The APK
  1.5 scanner was confirmed working on the owner's phone on 12 Nov 2026.
- The `barcodes` block in `firestore.rules` must be published by hand.
- Official power cuts (`/api/power-cuts`, 04): proven on the dev server only. Check after the next
  production deploy that Vercel (Mumbai region) can reach the TNPDCL site, and on the phone.
- Dark mode on Ledger: Ledger home was measured dark with a realistic sign-in. An earlier "Ledger
  stays light" result came from a test that faked the user too early. The other Ledger screens
  still need measuring.
- `app-version.json` `latestBuild` is still 2; the current APK is build 6.
