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
| [02-personal-stock](specs/02-personal-stock.md) | Stock app: list, add/edit groceries and medicines, alerts, reminders, receipt scan |
| [03-scanner-and-lookup](specs/03-scanner-and-lookup.md) | Barcode scanning (native and web), product name lookup, family barcode list, medicine names |
| [04-rates-and-news](specs/04-rates-and-news.md) | Gold and silver rates, power shutdown news |
| [05-ledger-customers](specs/05-ledger-customers.md) | Ledger home, customer book, customer detail, add/edit customer, photos, search |
| [06-ledger-inventory](specs/06-ledger-inventory.md) | Shop's rentable items |
| [07-rentals-and-bills](specs/07-rentals-and-bills.md) | Rentals, payments, bills (feature flag, currently off) |
| [08-android-app](specs/08-android-app.md) | Capacitor shell, launch splash, native plugins, APK build and release |
| [09-medicines](specs/09-medicines.md) | Today's doses, pills left, refills (uses the medicines in Personal stock) |
| [10-milk](specs/10-milk.md) | Daily milk, month calendar, milk bill and payment |
| [11-money](specs/11-money.md) | Monthly bills, income and spending, month balance |
| [12-reminders](specs/12-reminders.md) | Phone alarms for medicine doses, milk entry and power cuts: settings, scheduling, deep links |

## 2. Product

A family app for a small Tamil Nadu shop (Sri Amman), used mostly by the owner's parents on Android
phones. It is a set of **apps (modules) in one launcher**: the Apps screen (`/apps`) shows each one
as a big icon, Play Store style, and the user picks which one opens first. Today there are six:

- **Stock** (blue, module id `personal`, `/inventory`): the family's home stock of groceries and
  medicines, with alerts and a low-stock answer card.
- **Gold & Power** (amber-brown, `goldpower`, `/gold-power`): today's gold and silver rates and
  planned power shutdown news (split out of the old Personal home).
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
- **One place to change the colour (28 Dec 2026):** the `PALETTE` block at the top of `:root` in
  `globals.css`. `--brand` (+ `--brand-light` for dark, `--brand-tint`/`-ink` for the soft wash, and
  their `-dark` variants) is the single accent every personal app uses; `--ledger-color` /
  `--ledger-light` is the shop's green. Everything else (`--primary`, `--ring`, `--tint`, each
  `--module-<id>`, each `--icon-<id>`, the body gradient) derives from these, so changing `--brand`
  recolours the whole app. The block lists ready-to-paste HSL values for Indigo (current), Royal,
  Teal, Emerald, Forest, Clay, Plum, Berry, Slate and Graphite.
- **Home apps share the one accent; the Ledger (shop) is green throughout** — a deliberate
  two-context split (home = `--brand`, shop = `--ledger-color`). The per-app rainbow (rose/teal/
  purple/amber) was dropped for a single premium accent (owner, Dec 2026).
- Use only theme tokens from `globals.css` (`background`, `card`, `foreground`, `primary`, `muted`,
  `border`, `destructive`, `ok`, `warn`, `tint`). No raw hex colours in new code.
- Status text uses `ok` (done, paid) and `warn` (due, running out); both pass 4.5:1 in light and dark.
- `--module-<id>` is still the per-app token read by the launcher and `--app-bar`, but every personal
  app now resolves it to `--brand`; `--module-ledger` is the green; `--module-home` is the launcher ink.
- v3 tokens (outside the Ledger): `background` is the white page, `card` the soft grey card
  (#F2F4F7, dark #1E1F21), `--app-bar` equals the page colour (light top). `tint` /
  `tint-foreground` is each app's soft container colour (icon circles, tonal buttons, the selected
  tab, chip and segment), set per app for light and dark. The Ledger keeps its own tokens: grey
  page, white cards, green `--app-bar`.
- Icons on cards use `--icon-<id>`: the app colour in light, a lighter one in dark, so they stay
  readable on dark cards.
- Dark mode must work on every screen. Check new work in light and dark.

### Navigation (three levels, the same in every app)
1. **Apps launcher** `/apps`: a greeting and a Today card, then every app as a 60px round tinted
   icon in a 3-column grid (English and Tamil name, one status line, the whole tile a large target,
   never cut-off text), the opens-first card, and an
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

### App look (v3, Google-app style: every app except the Ledger)
- Chosen by the owner on 2026-12-27 after the colourful v2 and the classic look were both
  rejected: like Google Pay / Google apps, modern but calm. Target design:
  `claude-workspace/SimpleStock/v3-google-style-prototype.html` (outside the repo).
- Built from `src/components/apps/shared.tsx`: `Hero` (muted label, one big semibold number on a
  grey card), `Section` (sentence-case title), `ListGroup` (one `rounded-3xl bg-card` card with
  hairline rows), `IconBadge` (40px round icon: white circle on the grey card; `tint` for the row
  that needs attention), `StatTile`, `EmptyState`, `pill()` (rounded-full: `filled` = the one main
  action in the app colour, `tonal` = soft tint, `outline` = quiet), `chip()` (selected = tint),
  `fieldClass` (grey filled field), `cardClass`, and `NumberDialog` for numbers.
- Cards are `rounded-3xl bg-card` with no border and no shadow; a surface inside a card is
  `rounded-2xl bg-background`. Only floating things (sheets, the Undo snackbar, banners) cast a shadow.
- The app colour appears only as the filled button, the tint (circles, tonal buttons, selected
  tab/chip/segment/day) and small accent text. Status is coloured text (`text-ok`, `text-warn`,
  `text-destructive`). No gradients, emoji, coloured borders or strong icon tiles. Titles are
  sentence case and at most semibold; no uppercase tracking labels. Font: Figtree (outside the
  Ledger), Noto Sans Tamil for Tamil.
- Shared feedback in `src/components/apps/feedback.tsx`: `DoneScreen` (calm ticked-circle
  confirmation for Pay / Taken / Save milk, closes after 2.5 s) and `useUndo()` (Material snackbar
  with Undo for 5 s after a save or delete; render `{bar}` once per page).
- Inside these apps `--primary` is the app's own colour (lighter in dark mode, with dark ink
  `--primary-foreground`, because white on the lighter colours is under 4.5:1). The blue screens
  (Stock, Settings, the launcher, sign-in) do the same in dark mode.
- Medicines is the first app in the softer "premium" variant (owner's choice, 27 Dec 2026): a soft grey page with white `med-card` cards and a gentle shadow, gradient `med-pri` main button, capsule icons, round ticks (spec 09). It may be rolled out to the other apps later.
- shadcn primitives in `src/components/ui/*` are shared with the Ledger: restyle them at the call
  site with `className`, never in the primitive.

### Top of every screen
- Light top (v3): outside the Ledger the top bar is the page colour and runs up under the status
  bar (`#status-bar-strip` and the `header.sticky` border use `--app-bar`). The APK reads that
  colour and picks dark status icons on the light top and white ones in dark mode
  (`SystemBarsPlugin.wantsLightIcons`, by luminance), so no APK change was needed. The Ledger keeps
  its solid green bar with white icons. Colours still come from `--app-bar`, never from sampling
  what is on screen.
- Only two headers exist, both in shared components. Never hand-write a `<header>` on a page.
  - **App main screens** (each app's home and every bottom-nav tab) use `ModuleHeader`, a thin
    wrapper of `PageHeader` with Apps at the top-left and **Settings** at the top-right. Switching
    tabs must never change the header's size. There is no Ledger/Personal switch any more;
    switching apps goes through Apps.
  - **The launcher** uses `PageHeader nav="none" settings`.
  - **Every other screen** uses `PageHeader` (`src/components/ui/page-header.tsx`). Row 1 holds ONLY
    the way out (**Back** or **Apps**) and **Settings**, so it fits at 320px whatever the screen adds.
    Row 2 is the title with the screen's own buttons (Setup, Add, Edit, Delete, Print, Share) at its
    right; when they don't fit beside the title they wrap onto their own line (the title keeps at
    least ~7rem). Filter chips go inside it as `children`. The
    whole header is sticky, so Back never scrolls away. The title has the Tamil subtitle under it;
    `ModuleHeader` adds the app's icon in a tint circle. Only in the Ledger does `header.sticky`
    re-point the theme tokens so everything inside renders white on the green bar.
- Top-bar buttons (the parents must be able to find and read them):
  - Always use `HeaderButton`, `BackButton`, `AppsButton` or `SettingsButton` (or `headerButtonClass()` for a
    label element). Never use a ghost icon button, a text link or a hidden menu on the bar.
  - Each button is 48px tall, has a 24px icon **and a word** ("Back", "Settings", "Edit", "Add",
    "Print", "Share"), and is a soft grey pill (`bg-secondary`). Delete uses `danger`: red text on
    a light red wash. In the Ledger's green bar the `.hdr-btn` rules keep the white outline and the
    solid white Delete.
  - Words stay short so every button fits at 360px. Use "Add", not "Add new customer".
  - Back is always top-left and labelled "Back" (‹ chevron). It never adds a screen: it goes one
    step back when the previous in-app screen is its parent (`backHref`, or any screen when there
    is none), otherwise it replaces the current screen with `backHref` or home. The in-app trail is
    `src/lib/nav-stack.ts` (recorded by `NavTracker` in the layout), not `history.length`.
    Pushing the parent made Back loop between Settings and Reminders (fixed 22 Dec 2026).
  - "Saved, return to the list" uses `backTo(router, href)` from the same file, never
    `router.push`, so the phone's back key never returns to a finished form.
  - Every screen shows its header while loading and on errors, and unknown or switched-off routes
    show `not-found.tsx` with Back, so there is always a way out.
  - Apps (grid icon) is top-left on the app main screens only, where there is no Back.
  - Settings is always the last button at the top-right of the launcher and the app main screens,
    and nowhere else.
    Logout lives inside Settings, not in a menu.

### Phone size and two languages (27 Dec 2026)
- Phones (below 480px wide) render about 6% smaller (`html` font-size 15px; tablets keep 16px), at
  the owner's request ("zoomed in on the phone"). `text-xs` stays 12px and `h-11`/`min-h-11`/`w-11`
  stay 44px there, so text and targets never drop under the minimums.
- Tappable labels in two languages use `BiLabel` (shared.tsx): the English word with the Tamil
  smaller directly under it, never "English · Tamil" on one line (it broke badly at 320px). Plain
  text lines (subtitles, status) may still use "·".
- Every screen is measured at 320, 360 and 412px (light and dark) before a change is reported done.

### Brand (27 Dec 2026)
- The app is **Veedu · வீடு** ("home"), "by Sri Amman". The shop's own name, Sri Amman Samayal
  Pathirakadai, stays on the Ledger and printed bills. The Android package stays `in.sriamman.app`.
- Logo "Lit window" (owner's choice, option A of `claude-workspace/SimpleStock/veedu-logo-options.html`):
  a white house on an indigo tile (#2C3C7E → #16204A); its four windows are the apps, one lit amber
  (#FFB648). One master drawing; every icon file is rendered from it by
  `claude-workspace/SimpleStock/build-v3/make-icons.mjs` (Android mipmaps incl. round and
  monochrome, Android 12 splash icon, notification icon, old-phone splash, web icons, favicon).
- `src/components/app/veedu-mark.tsx` draws the logo in SVG + CSS (`vd-` classes in globals.css):
  `VeeduMark` (`intro` | `loop` | `static`), `VeeduWordmark`, and `VeeduIntro`, the opening screen
  (white, dark in dark mode): once per app launch (sessionStorage `veedu-intro-v1`), about 2.7 s,
  tap to skip. The house builds itself: the tile opens, the walls rise, the roof drops with
  gravity, the windows fly in from the four corners, one window flickers on, a shine sweeps, the
  letters rise. `BrandLoader` and `DataLoader` show the `loop` mark (the light hops window to window).
- Motion (globals.css "Motion"): screens fade in and their blocks rise 10 px (`src/app/template.tsx`;
  the wrapper animates opacity only, so sticky headers and fixed bars never move); the bottom-nav
  pill grows from the icon; sheets and the Undo snackbar spring up; buttons press to 0.96; the
  `DoneScreen` tick springs in, draws itself, ripples two rings and a burst of dots, with a 30 ms
  buzz. Everything stops for "reduce motion" (the logo shows finished).

### Starting the app
- The APK (1.6+) keeps its splash up until the page has painted its first screen
  (`SystemBarsSync` calls `setNativePageReady()`), at most 8 s, so the empty WebView (black) never
  shows. Until a page has painted, the WebView shows the page colour from the last visit.
- A screen that is waiting (sign-in check, redirect to login, loading) shows `BrandLoader`, never a
  blank page. After the native splash, `VeeduIntro` plays once per launch over whatever is loading.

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
`_MESSAGING_SENDER_ID`, `_APP_ID`; `SRIAMMAN_ENABLE_RENTALS`;
`SRIAMMAN_SHOP_NAME`, `_NAME_TA`, `_TAGLINE`, `_TAGLINE_TA`, `_PHONE`, `_ADDRESS`.

These are inlined at build time (listed in `next.config.mjs`, the only Next config).

`SRIAMMAN_ALLOWED_EMAILS` (comma-separated) is **server only** since 27 Dec 2026: it is not in
`next.config.mjs`, so the family's emails never appear in the app's code. The server reads it at run
time (`src/lib/allowed-users.ts`), together with `SRIAMMAN_FIREBASE_PROJECT_ID`.

### Who may use the app (27 Dec 2026)
- The app asks `/api/access` after sign-in (`src/lib/access.ts`, `useAccess` in `with-auth` and the
  login page); an allowed account is remembered on the phone (`access-v1`), so the app opens at once
  and offline. If the server can't be reached the app opens: the database rules still protect data.
- **No-access screen (29 Dec 2026):** a signed-in account that is NOT in the family no longer gets
  silently signed out. `AuthGate` and the login page render `NoAccess` (`src/components/Auth/no-access.tsx`):
  it shows the signed-in email (with copy), says Veedu is private to one family and to ask the head to
  invite that email, and offers "Use another account" (the only thing that signs out). The account
  stays signed in but can read nothing (rules + `/api/access` deny it). This is the friendly landing
  for a stranger who installs from the Play Store. See `docs/specs/13-family-and-access.md`.
- The database rules (`firestore.rules`, `storage.rules`, versioned, published with `firebase.json`
  or pasted into the Console) read the list from the Firestore document **`config/access`**
  `{ emails: ["…", "…"] }` (lower case), which no app can read or write. Keep it equal to
  `SRIAMMAN_ALLOWED_EMAILS`. Create `config/access` BEFORE publishing the rules, or every account is
  locked out. `inventory` updates must keep `userId`; `barcodes` accept only name, category,
  updatedBy (the writer), updatedAt. Storage: only `receipts/{uid}/…` images under 10 MB.

### API routes
- `/api/product-lookup`, `/api/power-cuts`, `/api/metal-rates`, `/api/shutdown-news`, `/api/access`
  require `Authorization: Bearer <Firebase ID token>` of a family account (`requireFamily` in
  `src/lib/server-auth.ts`: RS256 signature checked with Node crypto against Google's certificates,
  project, issuer, expiry, verified email; no package) and are rate-limited per account and route
  (per server instance). The app calls them with `apiFetch` (`src/lib/access.ts`). 401 no or bad
  token, 403 not family, 429 too many. Tests: `tests/server-auth.spec.ts`.
- Security headers (`next.config.mjs`): HSTS, Permissions-Policy (camera only), and a
  Content-Security-Policy limited to `frame-ancestors`, `base-uri`, `object-src`, `form-action`,
  `upgrade-insecure-requests` (scripts are not limited: Next's inline scripts would need nonces). A missing Firebase key fails the Vercel build with
`auth/invalid-api-key` while pre-rendering. The receipt scan (Genkit + Gemini) also needs a Google
AI key on the server. Whenever code reads a new variable, add it in Vercel too.

## 7. Build, deploy and release

- `npm run build` must pass after every code change, before the work is called done.
- `npm run lint` (ESLint 9) must show 0 errors.
- `npm test` (Playwright test runner, no browser) runs the logic tests in `tests/` (reminder rules,
  the API sign-in check).
  Browser tests that need mocked data stay in the harness worktree, never in this repo.
- **CI (29 Dec 2026):** `.github/workflows/ci.yml` runs typecheck, lint, `npm test` and a production
  build (placeholder env, no real keys) on every push and PR, so a broken change can't reach `main`
  — and from there the live site the Android app loads. Browser/mock e2e is not in CI yet (it needs
  the harness's mock seam brought in-repo behind a test flag); until then it runs by hand in the
  `ui-capture` worktree (`pw-e2e/`: `functions`, `edge`, `today-flash`, `reminders-app`, speed, …).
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

- The family's two emails are still in old commits of the public history (commit 39f7ad1, old
  `firestore.rules`) and in the production app's code until the next deploy. Rewriting the public
  history needs a force-push and does not remove copies already made, so it was not done.
- The new rules must be published by the owner (create `config/access` first, §6). Not yet verified
  with a real signed-in account: `/api/access` and the token check (tested with generated keys).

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
