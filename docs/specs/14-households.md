# 14 · Households (multi-family backend)

> Status: **PROPOSED / not built.** This supersedes the "Stage 4 — email invites / households"
> item in `docs/specs/13-family-and-access.md`. New session: read `docs/SPEC.md`, then spec 13 (the
> current on-device profiles), then this. Design review: `/jarvis-party` 31 Dec 2026.

## 1. Purpose & the shift
Today (spec 13) family profiles live **on one device** in a single `veedu-family-v1` JSON blob, and all
data is the one signed-in account's. Households make the family a **real, server-side object**: a person
installs the app, **starts their own family (they become head)** or **joins an existing one** (by in-app
email invite or a shareable code/link), can belong to **several families and switch**, and the **head can
switch between member profiles without signing out** while a non-head is **locked to their own profile**.

The design goal the owner set: **fast reads and no giant-JSON parsing.** So everything is **normalized
into small, directly-addressable documents** — never one blob.

## 2. Data model (Firestore)

### `users/{uid}` — the single read on sign-in
```
{ email, name, photo,
  memberships: {                      // MAP, not a query → the whole family list in one read
    "<familyId>": { role, memberId, familyName }
  },
  activeFamilyId: "<familyId>" | null,
  activeMemberId: "<memberId>" | null }   // head may change it; a non-head is pinned to their own
```

### `families/{familyId}`
```
{ name, headUids: ["<uid>", ...], createdAt, memberCount, updatedAt }
```

### `families/{familyId}/members/{memberId}`  — one small doc per person (no blob)
```
{ uid: "<uid>" | null,              // the member doc id === uid for account-linked members; synthetic
                                    // ("m<rand>") for device-only kids (no account)
  name, email: "<lower>" | null, role: "head"|"adult"|"teen"|"child", emoji,
  perms: { medicines, milk, money, personal, goldpower, ledger },  // Level 0–3 each (spec 13)
  caps: { money, settings, family },
  addedBy: "<uid>", addedAt }
```
For account-linked members **memberId === uid**, so security rules can check `exists(members/$(uid))`
with no query.

### Household **data** moves under the family (critical)
Medicines, milk, money, bills, stock, and the shop ledger move from `users/{uid}/…` to
**`families/{familyId}/…`** (same sub-structures). Reason: a user in two families must see each family's
data; data keyed by account would show the wrong family after a switch. Reads are **scoped by the path**
(`activeFamilyId`), never by a client flag. *(Per-person private data, if ever needed, stays under
`members/{memberId}/private/…`.)*

### Invite lookups — O(1), zero scanning
```
invites_by_email/{emailLower} → { familyId, role, invitedBy, createdAt, expiresAt }
invites_by_code/{code}        → { familyId, role, invitedBy, expiresAt, maxUses, uses, revoked }
```
Email invite = write `invites_by_email/{email}` (+ a mirror under `families/{fid}/invites` for the head's
list). Code/link = write `invites_by_code/{code}` (random, URL-safe). Both are read by **direct key**.

### Why this is fast
Sign-in = **1 read** (`users/{uid}`) → every family + role known. Open a family = `families/{id}` + members
(head reads the `members` subcollection; a non-head reads **only** `members/{ownUid}`). All lookups are
direct document gets — no collection scans, no mega-JSON parse.

## 3. Flows
1. **New install → sign in.** Read `users/{uid}`. Has memberships → enter app at `activeFamilyId`. None →
   read `invites_by_email/{email}`; prompt **Join [family]** (if invited) · **Start my own family (head)** ·
   **Enter an invite code**.
2. **Head invites by email** (in-app, no OS mail): write `invites_by_email/{email}` + a `families/{fid}/invites`
   row. The invitee sees it on their next sign-in. Head can **revoke** (delete the row).
3. **Head invites by code/link**: generate a code → `invites_by_code/{code}` with `expiresAt`, `maxUses`,
   `uses=0`. Share the text/link via WhatsApp etc. (purely a string; no mailto).
4. **Join**: email-invitee (verified email matches) or code-enterer creates their own `members/{uid}` doc +
   adds the family to `users/{uid}.memberships`. Code join increments `uses`.
5. **Switch family**: pick from `memberships` → set `activeFamilyId` (+ reset `activeMemberId` to own).
6. **Head switches profiles** (no sign-out): head reads all `members`, sets `activeMemberId`. **Non-head:
   `activeMemberId` is forced to their own uid; they cannot read other member docs.**
7. **Promote / demote**: a head sets a member `role` and adds/removes their uid in `families/{fid}.headUids`
   (multiple heads allowed).
8. **Remove / leave**: delete the member doc + the `memberships` entry.

> **Phase 1 built (2 Jan 2027, `feature/households`):** the target rules live in
> **`firestore.households.rules`** (kept separate from the live `firestore.rules` until cutover), the
> data-model types + path builders in **`src/lib/households.ts`**, and **`tests-rules/households.rules.test.mjs`**
> proves the rules on the Firebase emulator — **21 cases, all passing** (start-own, non-member denied,
> non-head can't read other members, email + code joins, self-grant head/caps blocked, expired code
> blocked, last-head guard, shared data member-only, user/invite isolation).

## 4. Security (Firestore rules, outline)
- `users/{uid}`: read/write only by that `uid`.
- `families/{fid}`: **read** if `request.auth.uid in headUids` **or** `exists(members/$(request.auth.uid))`;
  **write** family fields only if a head.
- `families/{fid}/members/{mid}`: a non-head reads/writes **only** `mid == request.auth.uid`; a head reads
  all and writes any (role, perms, remove).
- **Join (create own member)** allowed only if a matching **unexpired** invite exists:
  `get(invites_by_email/$(request.auth.token.email)).data.familyId == fid` (email **verified**), **or** a
  valid `invites_by_code/{code}` (passed by the client, checked `!revoked && uses < maxUses && now < expiresAt`).
- `families/{fid}/<data>`: read/write if a member of `fid`. Money amounts further gated by `caps.money`
  (client) — rules enforce family membership, the UI enforces the per-app `perms`/`caps`.
- Default-deny catch-all stays.

## 5. Edge cases (must all be handled)
| # | Scenario | Rule / behaviour |
|---|---|---|
| 1 | **Last head** demotes self or leaves | Block when `headUids.length == 1`; must promote someone first, or delete the family. |
| 2 | Invited **email ≠ signed-in email** | Email invite accepted only if `token.email` (verified) == invite email. Else offer code/start-own. |
| 3 | **Duplicate membership** (already in family) | Join is idempotent; re-accept just updates, never duplicates. |
| 4 | Remove the member who is a device's **active profile** | On next read, `activeMemberId` falls back to own/first; removed user is signed out of that family. |
| 5 | **Code reused / expired / revoked** | `uses < maxUses && now < expiresAt && !revoked`; else "invite no longer valid." |
| 6 | **Two heads edit one member** concurrently | Last-write-wins per field; use `updatedAt`; no blob so writes don't clobber unrelated fields. |
| 7 | **Offline join** | Queued write; membership appears when back online; UI says "joining…". |
| 8 | **Delete family** | Cascade: members, invites (`by_email`/`by_code` mirrors), and all `families/{fid}/<data>`. |
| 9 | User in **many families** | `memberships` map lists all; switching changes the data path; `activeMemberId` is per-family. |
| 10 | **Device-only child** later gets an account | Head links: set that member's `uid`; keep history. |
| 11 | **Head account deleted** | Deletion flow must transfer headship or delete the family first (ties to #1). |
| 12 | Non-head tries to **read others** | Rules block reads of other member docs; launcher shows only their own access. |
| 13 | **Invite code shared publicly** | Mitigated by `maxUses` + `expiresAt` + head revoke; never grants head role. |

## 6. Migration (from the current on-device single family)
On first launch of the households build with an existing `veedu-family-v1`: create one `families/{fid}` with
the signed-in account as head, convert each local profile to a `members/{…}` doc (account-linked for the
owner, device-only for the rest), move the account's existing `users/{uid}/…` data under `families/{fid}/…`
once, set `memberships`, then clear the old blob. One-time, idempotent, guarded by a `migratedHouseholds`
flag.

## 7. Children & legal (DPDP / Families Policy)
- **Young children stay device-only** (no account) → **no** Google Play Families Policy obligation and no
  separate child-account data. Consent for processing their data = the head (parent) adding them (DPDP 2023
  verifiable parental consent). Keep the privacy policy's children section aligned.
- **Teens/adults with their own Google account** join as real members. If children ever get real accounts,
  Families Policy + verifiable consent apply and must be designed first. **Needs legal check before public.**

## 8. Open decisions (owner)
1. Children: device-only (recommended) vs real accounts.
2. Promotion: multiple heads (recommended) vs transfer-only.
3. Timing: build **after** launch (post 14-day closed test) — recommended — vs before (delays launch weeks).

## 9. Gates & not-built
- **New screens** (onboarding prompt, invite-by-email, invite-code/link + WhatsApp share, family switcher,
  head profile switcher, promote/remove): **Needs HTML prototype approval** before building.
- **Needs legal check**: DPDP child-consent wording.
- Build order: **✅ data model + rules (Phase 1)** → onboarding/join → invites (email + code) → switch
  family → head profile-switch → promote/remove → migration (last). On `feature/households`; nothing
  reaches `main`/prod until the whole thing — including the migration — is proven, because the live
  site updates the parents' app instantly.
