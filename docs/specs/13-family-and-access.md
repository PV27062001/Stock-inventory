# 13 · Family profiles & access

> New session: read `docs/SPEC.md`, then this file. Design/rationale: `docs/PLATFORM-ARCHITECTURE.md`.

## Purpose
One family shares the account's data, but each person is a **profile** with a role and **per-app
access**, so a child sees only their medicines, a teen has no money, etc. Plus a friendly screen for a
signed-in account that isn't in the family.

On-device profiles are about **simplicity on a shared device, not hard security** — the data is still
the signed-in account's. Deciding what each person sees happens on the device.

## Stage 1 (29 Dec 2026) — built
- **Store** `src/lib/family.ts` (localStorage `veedu-family-v1`): `members[]` (`id, name, role, emoji,
  perms{moduleId→Level}, caps{money,settings,family}`) and `activeId`. `Level` 0–3 = Hidden / View /
  Add·edit / Full. Roles `manager | adult | teen | child` with `ROLE_DEFAULTS`; access is **per person**
  and overridable for any role (even Adult). Helpers: `canOpen`, `canEdit`, `hasCap`, `isCustom`,
  `ensureOwner` (creates the owner's Manager profile on first run, so a single user is unchanged).
  Hook `src/hooks/use-family.ts` (`useFamily` → members + `active`). With no profiles set, everything
  is allowed, so nothing breaks. **The family head** (anyone with `caps.family`) is the admin and always
  gets Full on every app — `levelFor` short-circuits to 3 — so the head is never locked out.
  `FAMILY_MODULES` lists **all six launcher apps** including **Ledger** (📒), so every app is tunable per
  person; the `FULL` preset grants `ledger: 3` (it had been `0`, which wrongly hid Ledger from the head).
- **FamilyGate** (`src/components/family/family-gate.tsx`), wrapped by `AuthGate` after "allowed":
  ensures the owner profile, and — only when there is more than one profile — shows **"Who's using?"**
  once per session (shared-tablet step; `sessionStorage veedu-picked`).
- **Settings → Family** (`/settings/family`): the **one** place for members. List (role chip, "You",
  "Custom" tag, email when set), add/edit (name, **optional email**, role presets, a **per-app**
  Hidden→Full editor that overrides the role, capability switches), remove, and **Switch profile**.
  Only a profile with `caps.family` (a Manager) can manage; others see a locked notice. Linked from
  Settings → Options.
- **Adding a member *is* the invite** (29 Dec 2026): a member may carry an `email`; when it's valid the
  editor shows **Send invite email** — a real `mailto:` (`inviteMailto`/`APP_URL` in `family.ts`) that
  opens the head's mail app with a prefilled "open the app, sign in with Google to join" message. Works
  with no backend. On a shared tablet most profiles need no email; it's for someone on their own phone.
  The old **duplicate** family block on `/settings` (a non-functional `son@example.com` + "Invite" mock,
  separate from this page) was **removed** — it was the "two separate family things" bug.
- **Launcher enforcement** (`/apps`): apps the active profile can't open show **locked** (greyed, 🔒,
  "No access") instead of opening; the opens-first app and the To-do list skip inaccessible apps.
- **Route guard** (`src/components/family/module-guard.tsx`, inside `FamilyGate` so it covers every
  signed-in route — 29 Dec 2026): maps the path to its app (`moduleIdForPath`) and, if the active profile
  can't open it, shows a "No access — ask the head" page **instead of the app**. Closes the direct-URL /
  deep-link bypass the launcher lock alone left open. This is UX enforcement on a shared device, **not** a
  security boundary (everyone is the same signed-in account; the real boundary is `firestore.rules` +
  `/api/access`). With no profile set, everything is allowed.
- **NoAccess** (`src/components/Auth/no-access.tsx`): see SPEC §6. Shown by `AuthGate` and the login
  page for a signed-in non-family account, instead of the old silent sign-out.

## Not yet built (next stages)
2. **Deep enforcement — route guard done (above).** Still to do: hide Money *amounts* where `caps.money`
   is off (cross-module masking), show the greeting/name as the active profile, and the **kids UI** for a
   child.
3. **Request access flow** — a locked app lets the member ask the head; the head gets a notification and
   approves with a level (View / Add·edit / Full). (Prototype: the family-access artifact.)
4. **Multi-family households backend** — the real server-side model (in-app invites by email + code/link,
   join/start-a-family onboarding, belonging to several families and switching, head switches profiles
   without signing out, non-head locked to self, promote to head). **Now fully designed in
   `docs/specs/14-households.md`** (supersedes this item). The current mailto-based "email invite" and the
   on-device single-family model above are the interim; households replace them. Build after launch.

## Verify
- Stage 1: `tsc`, lint and production build clean. Harness (29 Dec 2026): a seeded child profile locks
  Stock/Milk/Money/Gold/Ledger on the launcher and leaves Medicines open; the Family editor shows the
  role presets + per-app override; a non-manager profile sees the "only the head can manage" notice.
- **Access logic**: `tests/family-access.spec.ts` (runs in CI via `npm test`) — the head opens every app
  (incl. Ledger), `caps.family` overrides restrictive levels, a child opens only Medicines, no-profile =
  all allowed, every launcher app has a level in every role (so none ships Hidden by accident), and
  `moduleIdForPath` maps each guarded route while `/apps` + `/settings` stay ungated.
- Not on a real phone yet. The NoAccess, Who's-using and route-guard paths are gate-level (the harness
  replaces `AuthGate`), so they're verified by the logic test + build/types, not a harness screenshot.

## Open
- Launcher greeting still uses the Google account name, not the active profile's name (Stage 2).
- Direct URL to a locked module is not yet blocked (launcher hides it) — Stage 2.
