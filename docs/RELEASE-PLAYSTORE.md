# Play Store release notes (`release/playstore`)

First submission is kept lean so the review and the **Data Safety** form are simple.

## Branches
- **`release/playstore`** — lean, publish-ready. It now carries the **family profiles** feature (merged
  from `main` on 29 Dec 2026: profiles, per-app access, unified email invite, head-never-locked-out,
  Ledger tunable, the **route guard**) **minus** the two file/gallery touch-points in Stock → Add item:
  the item **image upload** (Firebase Storage) and **"Barcode from a photo"** (gallery picker). Deploy
  THIS to production before publishing (see "Architecture" below).
- **`feature/full-with-file-access`** — the full-featured version (image upload + barcode-from-photo),
  kept to fold back after launch.
- `main` is full-featured + family, but **with** file access.

## Family access — what's enforced for the store build
- On-device profiles (`docs/specs/13-family-and-access.md`): launcher lock **and** a route guard, so a
  locked app can't be reached by its URL either. Not a security boundary — the real boundary is
  `firestore.rules` (verified-email allowlist in an unreadable `config/access` doc) + `/api/access`
  (RS256 token check in `src/lib/server-auth.ts`). Access logic covered by `tests/family-access.spec.ts`.

## What a reviewer sees now
- **No gallery/file access and no image storage.** The app reads no photos/files and uploads none.
- **Barcode scanning is kept** via the **live camera** only (`getUserMedia` / native scanner) — nothing
  is stored. The number can also be typed.

## Android permissions (`android/app/src/main/AndroidManifest.xml`) and why each is there
| Permission | Reason | Play Store note |
|---|---|---|
| `CAMERA` | Live barcode scan | Declare: used to scan product barcodes, not stored |
| `POST_NOTIFICATIONS` | Medicine / milk reminders | standard |
| `SCHEDULE_EXACT_ALARM`, `USE_EXACT_ALARM` | On-time, offline reminders | **needs the Exact Alarm declaration** (alarm/reminder app) |
| `USE_FULL_SCREEN_INTENT` | Full-screen reminder when the phone is locked | **needs the Full-Screen Intent declaration** |
| `SYSTEM_ALERT_WINDOW` | Reminder overlay | justify as reminder alerts; drop if not essential |
| `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK` | Reminder sound | standard |
| `RECEIVE_BOOT_COMPLETED` | Re-arm reminders after a reboot | standard |
| `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` | Reminders survive Doze | justify briefly |
| `VIBRATE`, `WAKE_LOCK`, `INTERNET` | — | standard |

## Data Safety form (what to declare)
- **Photos/files:** none collected or shared ✅ (that's the point of this branch).
- **Personal:** email address — collected via Google sign-in, used for sign-in only. Family-member
  names/emails typed into Settings → Family stay in **this device's local storage** (not uploaded, not
  shared) — not "collected" in the Data Safety sense.
- **App activity / other:** the family's stock, milk and money entries are **stored** in Firestore
  (Google Cloud), encrypted in transit, tied to the signed-in account; user can request deletion.
- A **privacy policy URL is mandatory** — now **live**: `/privacy` and `/terms` (public, outside the
  sign-in group; middleware only gates `/kirayabook`). Aligned to the lean build (states **no photos/
  files collected**, on-device profiles, DPDP children note). Contact: `lamplightlabs@gmail.com`
  (`src/lib/legal-meta.ts`). Store listing URL: `https://amman-samiyana-kadai.vercel.app/privacy`.
- **Acceptance is enforced**: the login screen's sign-in button is disabled until the user ticks
  "I agree to the Terms of Use and Privacy Policy"; a `ConsentGate` also blocks the app for anyone
  already signed in who hasn't accepted. Acceptance is kept on-device (`veedu-tos-v1`) and recorded in
  Firestore (`users/{uid}.tos` = version + timestamp). Bump `TOS_VERSION` (`src/lib/consent.ts`) +
  `LEGAL_UPDATED` together to force re-acceptance.

## Architecture — important
The Android app is a thin Capacitor shell that loads the **live site**
(`capacitor.config.ts` → `amman-samiyana-kadai.vercel.app`). So removing a feature in this branch only
takes effect once this branch is **deployed to that production URL**. Before publishing:
1. Deploy `release/playstore` to production (so the live app matches what Data Safety declares).
2. Then build the signed AAB and submit.

## Still to do before submit (not code)
- ~~Privacy policy URL~~ — **done** (`/privacy`, `/terms` live). Set `CONTACT_EMAIL` to a real inbox.
- App icon + screenshots + store listing, signed AAB (upload key), the Exact-Alarm and Full-Screen-Intent
  declarations, content rating questionnaire, Data Safety form (no photos/files collected).
