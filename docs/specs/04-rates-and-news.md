# 04 · Rates and news

> New session: read `docs/SPEC.md`, then this file. Task: …

## Purpose
Two information panels on the Personal home (`/inventory`): today's gold and silver rates, and
planned power shutdowns.

## Gold and silver (`/api/metal-rates`, `src/components/app/gold-silver-rates.tsx`)
- **Primary source:** GoodReturns Coimbatore retail pages (what jewellers quote). Rupee amounts are
  read from the first row under each table heading. Silver per gram = the 10-gram figure ÷ 10.
- **Fallback:** international spot price (gold-api.com, USD per ounce) converted with the
  open.er-api.com rate (1 troy ounce = 31.1034768 g).
- The server caches the result for 5 minutes and the exchange rate for 1 hour. The component keeps a
  module-level cache so it doesn't flash on navigation.
- The panel switches between gold and silver and shows purity (22k default).
- `/api/gold-debug` is disabled and returns nothing useful.

## Power shutdowns (`src/components/app/shutdown-info.tsx`)
The panel answers "is there a planned power cut in my area?" first, then lists every planned cut in
Coimbatore, then the news.

**Official planned cuts (`/api/power-cuts`, `src/lib/power-cuts.ts`, `src/components/app/use-power-cuts.ts`)**
- Source: the official TNPDCL page `tnebltd.gov.in/outages/viewshutdown.xhtml`, the only official
  list (TNPDCL's own site links there). It needs a circle and a 6-digit code from an image per
  lookup. Decision (Dec 2026, owner's call): the app reads the code itself, for personal family use
  only, at low volume. Third-party copies were checked and rejected: myeb.in and powershutdown.in
  forbid scraping in their terms, and powershutdown.in copies this same official table.
- Flow per circle: `GET /api/power-cuts` opens a TNPDCL session and returns the code image (data:
  URL) and a token (session cookie, form action, ViewState). The browser draws the image on a canvas
  and `readCode` reads the digits by nearest match against 12×20 digit bitmaps (8 of 8 unseen samples
  right, in Chrome's decoder and in sharp). `POST /api/power-cuts {token, code, circle}` submits the
  form and returns the table rows. A wrong code returns the form again (no "Date Of Outage"), so the
  hook asks for a new image, up to 4 tries per circle.
- Circles: CBE/METRO 0435, CBE/NORTH 0430, CBE/SOUTH 0432, looked up one after another. Columns:
  date, town, substation, feeder, location, type of work, from, to.
- Cached on the phone for 6 hours (`localStorage` `power-cuts-v1`, plus memory). Refresh forces a new
  lookup. Only today and later are shown.
- **My area** (`localStorage` `power-area`, default "Thondamuthur") holds comma-separated area or
  street names. `matchesArea` ignores case, spaces and dots. Matching cuts get an amber border and
  "Your area"; the top card shows the next one, or a green "No planned power cut in your area".
- The route only accepts same-origin calls (`sec-fetch-site`), 6-digit codes and the three circle
  codes, sends an honest User-Agent and runs in Mumbai (`preferredRegion = 'bom1'`). No new
  environment variable and no new package.

**News (`/api/shutdown-news`)**
- Google News RSS search, refreshed every 30 minutes, shown below the official list, plus a link to
  the official TNPDCL page.

## Rules
- Both depend on outside websites: show the last known value or a clear "could not load" message,
  never an empty panel.
- These routes run during the build (they took over 60 seconds once and were retried), so keep
  their timeouts short.

## Open
- The GoodReturns page layout can change and silently break parsing. Not reviewed in this round.
- Power cuts: if TNPDCL changes the code image (font, colours, letters) or the form, the lookup fails
  and the panel shows "could not be loaded" with a link to the official page. Not yet proven from
  Vercel's Mumbai region or on the phone; proven on the dev server (21 Dec 2026: 3 of 3 circles on
  the first try, 15 cuts).
- Area names are typed once per phone (parents cannot type letters). A picker or Firestore setting
  shared by the family is a possible follow-up.
