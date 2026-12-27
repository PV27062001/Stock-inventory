# 12. Reminders

## What
Phone alarms for three things: medicine doses, the daily milk entry, and a planned power cut in the family's area (the evening before). Alarms live on the phone (Sri Amman app 1.7, native build 8). In a browser nothing is scheduled; the settings screen still works and says "Reminders need the Sri Amman app 1.7 on the phone".

## Files
- `src/lib/reminders.ts`: settings (load/save) and the pure `buildReminders`.
- `src/components/reminders/reminder-sync.tsx`: `ReminderSync`, renders nothing. Mounted once in the root layout.
- `src/app/settings/reminders/page.tsx`: the `/settings/reminders` screen. `/settings` links to it with a "Reminders" row.
- Native side: `src/lib/native.ts` (see 08-android-app).

## Data
Settings are per phone in localStorage `reminders-v1`:
`{ medicine:{on,style,sound,soundName?}, milk:{on,time,style,sound,soundName?}, power:{on,time,style,sound,soundName?} }`. `soundName` is the file name picked for `custom`, shown on the settings screen after a reload. Also `reminders-late-v1`: `{ <reminder id>: ring time }` for late power-cut reminders already sent (entries older than two days are dropped).
Defaults: medicine on, full screen, alarm; milk on, 07:30, pop-up, notification; power on, 19:00, pop-up, notification.
`style` is `full` (full screen with sound) or `popup`; `sound` is `alarm`, `notification`, `silent` or `custom` (a file picked from the phone, stored natively).
Invalid stored values fall back to defaults field by field.

## Flow
1. `ReminderSync` reads settings, the power area (`power-area`), the medicine items, the default milk litres and the power cuts.
2. After 1.5 s of no change it calls `buildReminders` and `scheduleReminders` (which REPLACES everything scheduled on the phone). Before building it reads today's taken doses (`medicineDoses`) and this month's milk entries. It does nothing when `remindersAvailable()` is false. Once signed out (auth finished loading, no user) it calls `scheduleReminders([])` so the previous account's medicine names stop ringing. It also reschedules when the app regains focus, so taken doses and a saved milk entry are re-read.
3. It re-reads settings on mount, on window focus, on `storage` events and on the `reminders-changed` window event, which the settings page fires after each change.
4. When a reminder or one of its buttons is tapped, `onReminderAction` gives a url and the sync component does `router.push(url)`.

`buildReminders`:
- Medicine: one daily reminder per dose slot that has a clock time (slots like "dose 2" with no time are skipped). Id `med-<itemId>-<HHMM>`. Title is the medicine name, body is dosage and notes. Button "Taken". If today's dose is already taken, the first ring moves to tomorrow.
- Milk: id `milk`, daily at the chosen time, only when a default litres amount (> 0) is set. Buttons "Save <n> L" and "Open milk". If today's milk entry already exists, the first ring moves to tomorrow.
- Power: for each planned cut matching the area, one reminder at the chosen time on the day before the cut; if that time has passed but the cut has not started, it rings once at now + 1 minute (title "Power cut today" for a cut today); the id is remembered in `reminders-late-v1` so resyncs neither repeat it nor drop it while it is pending. Cuts already started get nothing. Id `power-<date>` (suffix `-2`, `-3` for more cuts that day). Title "Power cut tomorrow", body is the time range and the substation. No buttons.

## Deep links the apps must handle
- `/medicines?taken=<id>&slot=<HHMM>`: mark that dose taken and show the done tick.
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
- If the dose or milk reads fail (offline), the sync schedules without the skip-today rule.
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

