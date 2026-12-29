# 01 · App shell

> New session: read `docs/SPEC.md`, then this file. Task: …

## Purpose
Everything around the apps (modules): the root layout, sign-in, the Apps launcher, the module
registry, the start screen, settings, theme, language, system bars, bottom nav, install and update
banners, and notifications.

## Screens
| Route | What it does |
|---|---|
| `/setup` | **Set up Veedu** (27 Dec 2026, APK 2.0): every permission on one screen, a row each with an icon, English + Tamil, why, and a big **Allow** (ticks as granted; re-read when the person returns from a system page): Notifications, Camera, Ring on time (exact alarms), Full screen reminders, Full screen while using the phone (over other apps), Keep reminders on (battery saver), and Photos and files (always "Ready": Android's picker needs no permission). "N of M ready" bar, **Continue/Done**, **Later**. Rows an older APK cannot report are hidden; outside the app it says to open Veedu on the phone. `SetupPrompt` (layout) opens it once after install, in the app, after sign-in, when something is missing; Done/Later sets `veedu-setup-v1` and it never opens by itself again. Settings → **Phone permissions** opens it any time. |
| Errors | `src/app/error.tsx` and `global-error.tsx` (27 Dec 2026) show `ErrorScreen` instead of Next.js's raw "Application error": the logo, "Something went wrong · ஏதோ தவறு நடந்தது", a big **Reload**, **Go to Home**, and the error text in small print to report. **Old build after a deploy** (a phone that kept the app open asks for files the new deploy removed: ChunkLoadError / failed dynamic import) reloads by itself once (`src/lib/stale-build.ts`, at most once a minute so an outage can't loop), from the error screens and from `StaleBuildGuard` (window errors and rejections, mounted in the layout). Proven in the harness with throw-on-mount test screens: a normal error shows the screen with no reload; an old-build error reloads once, then shows the screen. |
| `/apps` greeting | "Good morning/afternoon/evening" and the date are read from the phone's clock after the first paint (the server renders in UTC; computing them there caused a React hydration error after noon in India). |
| `/login` | Google sign-in, under the Veedu logo (`VeeduMark`), "Veedu", "வீடு · by Sri Amman" and a one-line description. Accounts not on the allowlist are signed out again, including after a mobile redirect sign-in. |
| `/` | Entry point only: redirects to the start app's home (Settings → Start screen), else `/apps`. Shows the brand loader meanwhile. |
| `/apps` | Apps launcher, v3 Google-app style (27 Dec 2026): light top (no coloured bar), Settings top-right, a greeting with the date in English and Tamil, the opens-first card, a **Today** card listing what is left in each app with a round tint icon and a small filled button, and the apps as a **3-column grid of 60px round tinted icons** (`--icon-<app>`) with name, Tamil and one status line. Earlier "Ink" style (superseded): `data-module="home"`: the bar is ink (`--module-home`, no shadow) and the ink band continues under it with today's date in English and Tamil. **The app that opens first** is an ink card half over the band: a 5px edge and solid icon tile in that app's colour, ★ Opens first, name + Tamil, today's status and a white 56px **Open <app>** button. The other apps are a **2-column grid** of white tiles (≥ 152px, 22px corners, hairline border, quiet shadow): a soft tinted icon (`--icon-<app>`), name 19px, Tamil name, and a status line with a dot (green = done today, orange = still to do, grey = information). With no app chosen there is no card, all six are tiles, and the link reads "Choose an app to open first". "Change which app opens first ›" → `/settings#start-screen`. |
| `/settings` | Members, language (English/Tamil), profile, start screen (`#start-screen`: Apps screen, then one row per app, the chosen one ticked), a Reminders row to `/settings/reminders`, notifications, dark mode, logout. v3 look: grey rounded-3xl groups, 40px round icon rows, sentence-case labels, pill language and start-screen choices (selected = tint), Logout as an outline pill. |
| `/ledger` | Redirects to `/kirayabook`. |

## Key files
- `src/modules/registry.ts`: `MODULES` (id, name, Tamil name, description, icon, `colorVar`,
  `homePath`, bottom-nav `tabs`) and `getModule`. Launcher order: Stock (id `personal`), Gold & Power (`goldpower`), Medicines, Milk, Money,
  Ledger. Money has tabs Month / Bills; Ledger's Rentals tab appears only when `RENTALS_ENABLED`.
- `src/components/apps/shared.tsx`: pieces shared by Stock, Medicines, Milk, Money and Gold & Power, in the v3 look (`pill`, `chip`, `cardClass`, `IconBadge` 40px circle with a `tint` tone) (see SPEC §5; `feedback.tsx` adds `DoneScreen` and a `useUndo` returning `{show, bar}`) (`NumberDialog`: a bottom sheet with the on-screen `Keypad`; `useUndo`: the Saved bar with Undo; `StatusBadge`; `Bi` English + Tamil label; `MonthSwitcher`, `StatTile`, `LoadingNote`, `ErrorNote`, `fieldClass`).
  `src/lib/dates.ts`: local-time day/month keys (never `toISOString`, which is UTC) and ₹ format.
- `src/components/apps/use-today-status.ts`: each tile's line for today, loaded per app so one failure never blocks the rest: Milk (today's litres / "Not entered today"), Medicines (doses left and the next time, or all taken; shares `src/lib/medicine-doses.ts` with the Medicines app), Money (spent today), Stock (items at or below their low-stock alert; Gold & Power has no status line yet), Ledger (customer count via `countCustomers`, a count-only query, no photos downloaded).
  - **No flash on return (29 Dec 2026):** the computed status is held in a module-level cache keyed by the day, so when you leave a module and come back the launcher remounts showing the last-known Today card (and tile lines) instantly, then refreshes in the background. Before, the state started empty on every mount, so the Today card flashed "All done / Nothing left" and re-fetched each time. A new day starts the cache fresh.
- `src/modules/module-paths.ts`: which route prefixes belong to which app (`moduleIdForPath`); `dataModuleForPath` adds `home` for `/apps` (`HOME_PREFIXES`); and
  `moduleScript()`, the same rule as head-script source. No React, so the layout can use it.
- `src/app/layout.tsx`: root layout. A head script (built from `moduleScript()`) sets
  `data-module` and the `dark` class before paint; it also holds the wrapper (`overflow-x-clip`, bottom padding) and the status and
  gesture-bar strips.
- `src/components/app/system-bars-sync.tsx`: sets `data-module` from the route (`moduleIdForPath`).
  Its first sync tells the APK the page has painted (`setNativePageReady`, ends the launch splash)
  and every sync sends the page colour (`pageColor`) for the next launch and sends the
  status and navigation bar colours to the phone (from `#status-bar-strip` and `#app-bottom-nav`).
- `src/components/ui/page-header.tsx`: `PageHeader` (`nav`: `back` | `apps` | `none`, actions,
  `settings`, title) plus `HeaderButton`, `BackButton`, `AppsButton`, `SettingsButton` and
  `headerButtonClass` (SPEC §5).
- `src/components/ui/module-header.tsx`: an app's main-screen header, `PageHeader nav="apps"
  settings`. The old Ledger/Personal switch, `module-toggle.tsx` and the two-card home chooser
  were removed.
- `src/components/ui/bottom-nav.tsx` (`#app-bottom-nav`): the current app's `tabs` from the
  registry, nothing for apps without tabs (only Ledger has them). `conditional-bottom-nav.tsx`
  shows it only when signed in.
- `src/components/Auth/with-auth.tsx`: guards private pages; `src/lib/allowed-users.ts`. While
  checking sign-in or redirecting to login it shows `BrandLoader` (it used to render nothing, a
  blank screen for about a second).
- `src/firebase/auth/*`: `AuthProvider` (user starts as `null`, filled by `onAuthStateChanged`).
- `src/hooks/use-dark-mode.ts` (`simplestock_theme`), `use-language.tsx` (`simplestock_lang`,
  strings in `src/lib/translations.ts`), `use-start-page.ts` (`start-page`: `apps` (default, not
  stored) or a module id; old values `inventory`, `kirayabook` and `ask` are read as `personal`,
  `ledger` and `apps`; unknown values fall back to `apps`; `startPath()` gives the route).
- `src/components/install-banner.tsx` (browser only, hidden in the app),
  `app-update-banner.tsx` (app only, compares the APK build with `public/app-version.json`).
- `src/components/app/notification-watcher.tsx`, `src/hooks/use-notifications.ts`: one low-stock
  notification a day, through the native plugin in the app or the browser API on the web.
- `public/sw.js`: PWA service worker (browser installs only).

## Rules
- Follow SPEC §5. The shell owns the status and navigation bar rules; never colour system bars
  from page content.
- The user must start as `null` on both server and client. Reading a signed-in user synchronously
  on the client causes a React hydration error (#418); React then rebuilds the page and drops the
  `dark` class.
- Preferences live in `localStorage` and are unknown until mounted; read them in effects.

## Verify
- Last run (19 Nov 2026, production build, headless Chrome): 12 routes x 360 and 393px x light and
  dark x top and scrolled, 0 problems. Launcher: Settings only, 2 tiles at least 96px, no cut
  text. App main screens: Apps first, Settings last. Inner screens: Back first, no Apps. Back logic and
  `backTo` live in `src/lib/nav-stack.ts` (SPEC §5); Milk home uses `ModuleHeader` like the other apps. Bar
  buttons 48px, no overlap, no horizontal scroll, sticky header at 0, bar = module colour = status
  strip, bottom nav only on Ledger. Start page: 8 saved values land on the right screen. Flow:
  tile → app, Apps → launcher, Change → Settings start screen in view, choosing Ledger saves it
  and stars it.
- Every route in light and dark, at the top and scrolled: status-bar colour, header, bottom nav,
  `--nav-bar-color` equal to the nav's background.
- Sign-in with an allowed and a not-allowed account.

## Open
- Dark mode on Ledger screens other than home is not yet measured (SPEC §10).
- Allowlist empty means everyone gets in on the client (SPEC §4).

## One sign-in guard (Phase 0, 28 Dec 2026)
- Every signed-in screen lives in the route group `src/app/(app)/` (URLs unchanged: `(app)` is not
  part of the path). `src/app/(app)/layout.tsx` renders `AuthGate` (`src/components/Auth/with-auth.tsx`):
  signed out goes to `/login`, an account the server says is not allowed is signed out
  (`/login?denied=1`), the brand loader shows meanwhile. Pages no longer wrap themselves (`withAuth`
  is gone). Outside the group: `/login`, `/api/*`, the error and not-found pages.
- Before this, 18 screens had no guard at all (the whole Ledger, Stock, Add item, Alerts, Gold &
  Power). Proven on the production build, signed out in a fresh browser: all 32 signed-in URLs end
  on `/login` (rental screens, switched off, show "Not available"), `/add` is 404
  (`claude-workspace/SimpleStock/pw-guard`).
- The old `/add` page was removed: unlinked, it wrote stock to `users/{uid}/inventory` (not where the
  app reads) and exposed the receipt AI action. Stock is added at `/add-item`.
- The AI server actions (`processReceipt`, `voiceInventoryAssistant`) take the caller's ID token and
  check it (`requireFamilyToken`, 10 calls a minute per account); neither is used by a screen now.
- Sign-out clears the kept household data, then stops Firestore and deletes its copy on the phone
  (`terminate` + `clearIndexedDbPersistence`) and reloads to `/login` (`signOut(to)`). Not yet run
  with a real account.
- ESLint 9 (`eslint.config.mjs`, Next's core-web-vitals + TypeScript rules); `npm run lint` must show
  0 errors (38 warnings remain: unused variables, `<img>` instead of `next/image`). The production
  build still skips lint (`eslint.ignoreDuringBuilds`). Lint found a real bug that was fixed: the
  sign-in screen did not re-check when `/api/access` answered.

## Loading shows skeletons, not the logo (28 Dec 2026)
- Owner: "still I see the icon on loading." While a screen loads it now shows a **shimmer skeleton of
  its shape** (Facebook-style), never a spinning logo. One shared set in `src/components/ui/skeleton.tsx`
  — `Skeleton` (the `.sk-shimmer` block, which stops under reduced-motion), `SkeletonCard`,
  `ContentSkeleton` (a card + rows, inside a screen) and `ScreenSkeleton` (full screen with a header
  row). Build loading states only from these.
- DRY: `LoadingNote` (used by ~15 screens) and `DataLoader` now render skeletons, so every screen that
  used them switched at once with no per-file change; `AuthGate` and `/` show `ScreenSkeleton` instead
  of `BrandLoader`. `BrandLoader` stays only on the sign-in screen. Proven in the harness: a loading
  Money screen shows shimmer blocks and no icon (`pw-e2e/motion-shot.spec.ts`).

## Reduce-motion keeps the smoothness; a sound on finishing a task (28 Dec 2026)
- **Reduce motion = gentle cross-fades, not "off".** Owner: on reduce-motion everything snapped, yet
  other apps still felt smooth. Correct behaviour (and what good apps do): under
  `prefers-reduced-motion` keep opacity cross-fades and the light press on tap (not vestibular), and
  drop only MOVEMENT — slides, rises, spring pops. So screens still cross-fade in and sheets/the
  success tick fade without sliding (globals.css reduce-motion block; `.screen-enter` keeps its fade).
- **Finish sound.** `src/lib/task-sound.ts` plays a soft three-note chime (Web Audio, no files) from
  one place — `DoneScreen` — so every finished task (Taken, Paid, milk Saved) chimes the same. Off
  when **Settings → Sound** is off (`veedu-sound`); the phone needs one tap first (browser rule). The
  done screen now clears in 1.8 s (was 2.5 s).
