# 12. Reminders

## What
Phone alarms for three things: medicine doses, the daily milk entry, and a planned power cut in the family's area (the evening before). Alarms live on the phone (Sri Amman app 1.7, native build 8). In a browser nothing is scheduled; the settings screen still works and says "Reminders need the Sri Amman app 1.7 on the phone".

## Files
- `src/lib/reminders.ts`: settings (load/save) and the pure `buildReminders`.
- `src/components/reminders/reminder-sync.tsx`: `ReminderSync`, renders nothing. Mounted once in the root layout.
- `src/app/(app)/settings/reminders/page.tsx`: the `/settings/reminders` screen. `/settings` links to it with a "Reminders" row.
- Native side: `src/lib/native.ts` (see 08-android-app).

## Data
Settings are per phone in localStorage `reminders-v1`:
`{ medicine:{on,style,sound,soundName?}, milk:{on,time,style,sound,soundName?}, power:{on,time,style,sound,soundName?} }`. `soundName` is the file name picked for `custom`, shown on the settings screen after a reload. Also `reminders-late-v1`: `{ <reminder id>: ring time }` for late power-cut reminders already sent (entries older than two days are dropped).
Defaults: medicine on, full screen, alarm; milk on, 07:30, pop-up, notification; power on, 19:00, pop-up, notification.
`style` is `full` (full screen with sound) or `popup`; `sound` is `alarm`, `notification`, `silent` or `custom` (a file picked from the phone, stored natively).
Invalid stored values fall back to defaults field by field.

## Flow
1. `ReminderSync` reads settings, the power area (`power-area`), the medicine items, the default milk litres and the power cuts.
2. 0.4 s after a change it calls `buildReminders` and `scheduleReminders` (which REPLACES everything scheduled on the phone), twice: first at once from what the phone knows (taps kept in `doses-marked-v1`, the last dose list read, the last milk answer), then again with today's taken doses (`medicineDoses`) and this month's milk entries read from the server, only if that changes the list. See "Taken stops the alarm" below. It does nothing when `remindersAvailable()` is false. Once signed out (auth finished loading, no user) it calls `scheduleReminders([])` so the previous account's medicine names stop ringing. It also reschedules when the app regains focus, so taken doses and a saved milk entry are re-read.
3. It re-reads settings on mount, on window focus, on `storage` events and on the `reminders-changed` window event, which the settings page fires after each change.
4. When a reminder or one of its buttons is tapped, `onReminderAction` gives a url and the sync component does `router.push(url)`.

`buildReminders`:
- Medicine: ONE daily reminder per time of day (Morning, Afternoon, Evening, Night), at the clock time the Medicines home shows for it (`clocksFrom`, spec 09), for every tablet of that time of day (`todOf`; doses with no clock time are skipped). Id `med-<m|a|e|n>`. Title "Morning tablets · 8:00 am", body one line per tablet still to take ("Dolo 650 · 1 tablet, after food"). Button "Taken" → `/medicines?taken=all&tod=<m|a|e|n>`. When every tablet of that time is taken today, the first ring moves to tomorrow and the reminder carries `doneDate` = today (see below). A time switched off in `medicine.muted` (the screen's clock time) makes no reminder.
- Milk: id `milk`, daily at the chosen time, only when a default litres amount (> 0) is set. Buttons "Save <n> L" and "Open milk". If today's milk entry already exists, the first ring moves to tomorrow.
- Power: for each planned cut matching the area, one reminder at the chosen time on the day before the cut; if that time has passed but the cut has not started, it rings once at now + 1 minute (title "Power cut today" for a cut today); the id is remembered in `reminders-late-v1` so resyncs neither repeat it nor drop it while it is pending. Cuts already started get nothing. Id `power-<date>` (suffix `-2`, `-3` for more cuts that day). Title "Power cut tomorrow", body is the time range and the substation. No buttons.

## Deep links the apps must handle
- `/medicines?taken=all&tod=<m|a|e|n>`: mark every tablet of that time of day taken and show the done tick ("4 tablets taken"). Each new link is handled once, also while Medicines is already open (Morning, later Night).
- `/medicines?taken=<id>&slot=<HHMM>`: (reminders made before 27 Dec) mark that one dose taken.
- `/milk?add=default`: save today's default amount and show the done tick.
- `/gold-power`: the power panel.

## Settings screen
One card per kind: on/off, time (milk, power), Full screen with sound or Pop-up, sound (Alarm / Notification / Silent / My music, showing the chosen file name), and "Test in 5 seconds". A Permissions card lists notifications, exact time and full screen with an Allow button for each one missing; it re-checks when the app regains focus. Tamil under labels; buttons at least 48 px.

## Rules
- Web code reaches native only through `src/lib/native.ts`.
- Settings never leave the phone; no secrets or family data are stored.
- The list sent to the phone is always complete (replace, not add), so removing a medicine or turning a kind off removes its alarms.

## Open items
- Not tested on a phone yet (alarms, full screen, permissions, custom sound, action buttons).
- The late power reminder can ring at night if a cut is published then.
- Offline with nothing kept on the phone yet (first start), the sync schedules without the skip-today rule until a read succeeds. Milk saved while the server read is slow can ring once (milk has no on-phone mark yet).
- Medicine slots without a clock time get no reminder.
- Depends on the native builder exporting the reminder API in `native.ts`; the medicines and milk apps must handle the deep links above.

## Full screen while the phone is in use (APK 2.0)
- Android shows a full-screen reminder as a pop-up (heads-up) while the phone is unlocked and in use;
  the full screen only appears when the screen is off or locked (Google's Clock behaves the same).
- 2.0 adds the optional **Display over other apps** permission (`SYSTEM_ALERT_WINDOW`). Settings,
  Reminders shows a row "Full screen while using the phone" with **Allow** (opens the system page via
  `request('overApps')`; `permissions()` returns `overApps`, missing on older APKs, where the row is
  hidden). With it allowed, `ReminderRingService.ring` opens `ReminderAlarmActivity` directly for a
  full-screen reminder, so it covers the app in use.

## Medicine reminders (27 Dec 2026)
- The notification text is "1 tablet · after food" (from the medicine's `doseAmount` and `withFood`), not the old dosage number.
- `reminders-v1` `medicine.muted`: clock times (HH:MM) that must not ring on this phone, set from the Medicines home ("Ring the phone" off in the time sheet). `buildReminders` skips doses at those times.
- Changing a time of day on the Medicines home rewrites the medicines' `reminderTimes`; `ReminderSync` re-arms from the new times (its change key includes `doseAmount` and `withFood`).

## Keeping alarms in step (bug fix, 27 Dec 2026)
- Bug: a dose marked **Taken** still rang. Each screen and `ReminderSync` had its own copy of the
  data, and `ReminderSync` only re-read today's doses when the app came back to the front, so the
  alarm for that dose stayed armed for today.
- Fix (`src/lib/data-events.ts`): `markDoseTaken`, `unmarkDose`, `setMilkDay`, `clearMilkDay` and
  `saveMilkSettings` fire `household-changed`; `ReminderSync` listens and re-reads today's doses,
  milk and the milk default, then re-arms (today's ring is skipped for anything done). `useInventory`
  fires `inventory-changed` after add/update/delete and every other instance (including
  `ReminderSync`) re-reads, so new medicines and moved times reach the alarms at once.
- The re-arm runs 0.4 s after a change (was 1.5 s) so it finishes before the app can be closed.
- Proven in the harness with a stand-in for the phone's alarms (`build-v3/alarm-probe.py`,
  `alarm-test.mjs`): Taken on a dose due tonight moved its alarm to tomorrow at once; undo put it back.

## Taken stops the alarm (root-cause fix, 27 Dec 2026)
Owner: "even if I give Taken the pop-up is still coming", after two earlier fixes. Causes found and
fixed, each with a test (`tests/reminders.spec.ts`, and the harness end-to-end run below):
1. **No update ever reached the phone.** `getReminderPlugin()` was `async` and returned the Capacitor
   plugin object. That object answers every property, `then` too, so `await` treated it as a promise
   and waited forever: `Reminder.schedule` was never called after Taken, a new time or a style change,
   and the phone kept ringing the last list it had stored; the notification's Taken listener was never
   added either. Fixed in `src/lib/native.ts`: the plugin is handed out wrapped (`{ Reminder }`) and
   cached. Rule: never return a Capacitor plugin object from an async function.
2. **One reminder per tablet.** Two tablets at one time made two pop-ups, and Taken on one left the
   other ringing. Now one per time of day with one Taken for all (see buildReminders above).
3. **Older medicines ignored "Ring the phone: off"** when saved with their own time (9:00 under an
   8:00 Morning). The reminder now uses the screen's clock time.
4. **A second Taken link was ignored** while Medicines stayed open (`handledLink` was set once).
5. **Taken waited for the internet.** Marks are kept on the phone at the tap (`rememberDose` in
   `src/lib/dose-id.ts`, localStorage `doses-marked-v1`: today's taps plus the last server list) and
   announced at once; `ReminderSync` re-arms from them first (`takenToday`), so a weak signal or a
   failed read never keeps today's ring. A failed save undoes the mark. Several tablets are marked
   together, not one save after another.
6. **Already ringing / snoozed (APK 2.1).** A reminder with `doneDate` = today: `Reminder.schedule`
   stops its ringing, clears its notification and drops its snooze (`clearDone`); the alarm receiver
   and a snooze never ring a reminder done today; reminders that disappear from the list (the old
   `med-<item>-<HHMM>` ids) are cleared the same way. Taken tapped on the locked alarm screen whose
   unlock is cancelled is kept (`pendingOpen`) and handed to the page when the app next opens.
   Older APKs ignore `doneDate`; the moved first ring still stops today's alarm.

Proof (harness build, fake Android plugin recording every list sent to the phone, Playwright,
`claude-workspace/SimpleStock/pw-e2e`): one Morning reminder at the 8:00 the screen shows; Taken on
the notification marks all Morning tablets and the phone gets `doneDate` and tomorrow 8:00 (also after
a reload); slow saves (0.8 s): phone told in 0.45 s; weak signal (reads 4 s): 0.45 s; one-tablet old
link leaves Morning ringing for the rest; Morning off silences it; Morning then Night Taken with the
screen open both reach the phone. Before fix 1 the same harness showed `Reminder.schedule` never called.
`npm test` runs the 15 logic tests. Not yet run on a real phone (APK 2.1 native parts untested).

## Review fixes (27 Dec 2026)
- Taps kept on the phone (`doses-marked-v1`) now carry the time of the tap and count over the server
  only until a server read that started after them comes back (`keepServerDoses(date, ids, readAt)`).
  An Undo on another phone is no longer overruled for the rest of the day.
- Medicines `today` follows the clock (focus, visibility, every minute); a read for a day that has
  ended is dropped. A Taken link waits up to 1.5 s for a fresh dose list, then uses the kept one; it
  says so when it no longer matches a medicine time instead of doing nothing.
- Several tablets: each mark is saved on its own (`allSettled`); stock changes only for marks that
  were saved, with `adjustQuantity` (server-side increment), so Undo puts back exactly what was taken
  and a stale count kept on the phone never overwrites a newer one.
- Security: `MainActivity` is exported, so a reminder tap is accepted only with this phone's secret
  `token` (made once, `tapToken`), and only in-app paths are opened (`isAppPath` in Java, the same
  check in `ReminderSync` before `router.push`). Another app can no longer mark doses taken, add milk
  or open an outside page through the app.
- APK 2.1: a kept lock-screen Taken (`pendingOpen`) is used only on the same day and within 6 hours;
  `Reminder.schedule` clears done reminders on the main thread; a refused foreground start still
  shows the notification.
- Sign-out also clears `reminders-late-v1`, and clears everything kept before signing out.
- Proof: `npm test` 17 logic tests; harness end-to-end 11 tests (`pw-e2e`), including "an outside link
  never leaves the app" and weak signal (phone told in 2.0 s with 4 s reads).

## One live source of truth (28 Dec 2026)
Owner's question: "why keep a note and a 10-minute window — just write to the DB." Right. The only
reason any local step exists is that the alarm is on the phone (Android `AlarmManager`, so it fires
offline and on time), so after Taken the phone has to rebuild its own alarm list and must know "is it
taken?". The earlier code answered that by re-reading the server, which raced the write; the note and
the 10-minute window were patching that race — a second local record of the same fact.

Now there is one: Firestore's own on-device cache. `household.ts` exposes `watchDosesForDay`,
`watchMilkMonth` and `watchMilkSettings` (`onSnapshot`), and the hooks `useDosesForDay`, `useMilkMonth`,
`useMilkSettings` (`src/firebase/apps/use-doses.ts`). A tap writes to Firestore; the cache reflects it
at once (read-your-writes), offline too, so:
- `ReminderSync` reads today's taken doses and today's milk from the live cache and re-arms (0.3 s
  debounce). No two-phase read, no `within`/timeout, no `takenToday`.
- The Medicines screen's ticks come from the same live cache (`taken` derived from `useDosesForDay`),
  so a tap shows instantly and offline; the write-only `setDoses` just fires the save + adjusts stock,
  and a truly failed write is rolled back by Firestore (the tick disappears) with the count put back.
- A change on another phone flows in through the same listener, with no 10-minute guess.

Deleted: the whole note — `rememberDose`/`keepServerDoses`/`takenToday`/`hasKeptDoses`/`keptTaken`
(`dose-id.ts` is now just `doseId`), the `doses-marked-v1` key, the `household-changed` event, and the
two-phase re-arm. This supersedes "Taken stops the alarm" item 5, "Review fixes" (the `doses-marked-v1`
and stock-count paragraphs), and "Taken sticks even when taken early".

Verified: the medicine reminder is cancelled when the dose is taken BEFORE its scheduled time (clock
7:00, Morning at 8:00 -> doneDate + tomorrow) at the logic level (`tests/reminders.spec.ts`) and end to
end — the phone is told "done today" ~0.4 s after Taken, including on a weak signal (`pw-e2e/reminders-app.spec.ts`).
