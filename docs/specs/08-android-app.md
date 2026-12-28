# 08 · Android app

> New session: read `docs/SPEC.md`, then this file. Task: …

## Purpose
A Capacitor 7 shell (`in.sriamman.app`, "Sri Amman") that loads the live site and adds what a web
page can't do.

## Shell (`capacitor.config.ts`)
- `server.url` = the live Vercel site; `allowNavigation` = only that host, so other links open in
  their own apps (dialer, WhatsApp).
- The fallback page `native-shell/index.html` shows when the site can't load.
- `adjustMarginsForEdgeToEdge: 'auto'`, no mixed content, WebView debugging off.
- Plugins: Firebase Authentication (native Google sign-in handed to web Firebase), Local
  Notifications, App, and two local plugins.

## Launch splash (1.6+)
- `AppTheme.NoActionBarLaunch` (`res/values/styles.xml`) sets `windowSplashScreenBackground`
  (`#F8F9FA`), `@drawable/ic_splash` (1.9: the Veedu tile as an indigo circle with the house; the
  white launcher foreground would vanish on the light background) as the icon, and `postSplashScreenTheme`.
  Older phones show `drawable*/splash.png`: white with the Veedu icon in the middle.
- `MainActivity` calls `SplashScreen.installSplashScreen` and keeps it on screen until
  `MainActivity.markPageReady()`: from the web's `SystemBars.ready()` (sent after the first
  screen has painted), or the WebView's `onPageLoaded` (older web code, or the offline error page),
  or 8 s at most.
- The WebView background is set to the page colour saved from the last visit
  (`SystemBarsPlugin.savedPageColor`, SharedPreferences `system_bars`), default `#F8F9FA`, so a
  slow first paint shows the app's light or dark background, not black.

## Local plugins (`android/app/src/main/java/in/sriamman/app/`, registered in `MainActivity`)
- `SystemBarsPlugin`: sets status and navigation bar colours; icon colour follows the colour.
  `setStyle` also takes `pageColor` (saved for the next launch); `ready()` ends the launch splash.
  Older APKs reject `ready()`; the web ignores that.
- `NativeBarcodePlugin` + `BarcodeScanActivity`: the built-in scanner (see 03). Dependencies:
  `com.google.mlkit:barcode-scanning:17.3.0`, `androidx.camera:camera-camera2/lifecycle/view:1.4.2`
  (security-scanned clean on 7 Nov 2026).
- `ReminderPlugin` ("Reminder", 1.7 / build 8+): medicine, milk and power-cut reminders that run on the
  phone. `schedule({list})` replaces all reminders and stores them in SharedPreferences ("reminders");
  `test({reminder})` fires one in 5 s; `permissions()` returns `{notifications, exactAlarm, fullScreen}`;
  `request({which})` shows the notification prompt or opens the exact-alarm / full-screen settings
  page; `pickSound()` stores a chosen audio file (`sound_uri`, `sound_name`). Taps on a reminder or its
  buttons reach the page as the `reminderAction` event `{reminderId, actionId, url}` (retained until
  the page listens, so a cold start gets it). Web side: `src/lib/native.ts` (`REMINDERS_BUILD = 8`;
  every call is a no-op in a browser or on an older APK).
  Classes: `ReminderItem` (model), `ReminderScheduler` (AlarmManager `setAlarmClock`, falling back to
  `setAndAllowWhileIdle` when exact alarms are refused; four notification channels; daily reminders
  re-booked), `ReminderReceiver` (fires, shows, re-books), `BootReceiver` (re-arms after boot, app
  update, clock or timezone change), `ReminderSound` (alarm / notification / silent / custom),
  `ReminderRingService` (foreground service, type mediaPlayback: for 'full' style and custom sounds the
  receiver starts it; it posts the reminder as its ongoing notification with the full-screen intent,
  plays the looping USAGE_ALARM sound for up to 1 minute (20 s for non-full) and vibrates, so the
  alarm rings even if the alarm screen never opens. It stops when every active reminder is
  dismissed, snoozed or opened (actions, Dismiss, swipe via the delete intent), or at time-up, when
  the notifications stay as plain swipeable ones. If Android refuses the background start, the
  receiver falls back to a plain notification on the sound's channel),
  `ReminderAlarmActivity` (full-screen alarm over the lock screen: dark neutral layout, 64 dp buttons;
  UI only, a queue of every pending reminder, each with its own actions, Snooze 10 min and Dismiss; a
  new one adds to the list; it closes when the list is empty and silences the service per item).
  `MainActivity` forwards intent extras (`reminder_id`, `action_id`, `url`, `notif_id`) in `onCreate`
  and `onNewIntent`, then replaces its intent with an empty one so a recreate does not replay it.
- Rules: `canScheduleExactAlarms()` and the exact-alarm settings page are used only on Android 12 (API 31)
  and up; below that exact alarms are always allowed. Notification permission uses
  `areNotificationsEnabled()`; when it is off and the system prompt cannot show (permanently denied, or
  below Android 13) `request('notifications')` opens the app's notification settings. Daily reminders
  store their local HH:MM and are recomputed on boot, app update, time change and timezone change (so a
  zone change keeps the wall-clock time). `ReminderReceiver` treats an alarm up to 60 s early as due and
  moves a daily reminder past now + 60 s, so it does not ring twice.
- Permissions added in 1.7: SCHEDULE_EXACT_ALARM (SDK 32 and below), USE_EXACT_ALARM,
  USE_FULL_SCREEN_INTENT, RECEIVE_BOOT_COMPLETED, WAKE_LOCK, VIBRATE, FOREGROUND_SERVICE,
  FOREGROUND_SERVICE_MEDIA_PLAYBACK (POST_NOTIFICATIONS already there).
  No new Gradle dependency.

## Build
```
JAVA_HOME = E:\Git Repos\tools\jdk-21
ANDROID_HOME = C:\Users\praveen\AppData\Local\Android\Sdk
npx cap sync android
cd android && ./gradlew assembleRelease
copy app/build/outputs/apk/release/app-release.apk → deploy/SriAmman-<version>.apk   (gitignored)
```
- Signing key path comes from `android/keystore.properties` (gitignored). Every APK must use the
  same key, or phones refuse the update.
- Bump `versionCode` and `versionName` in `android/app/build.gradle`. Current: **2.1 / build 12** (27 Dec 2026: reminders done today (`doneDate`) are cleared on the phone: ringing, notification and snooze; the receiver and snoozes never ring them; Taken on the locked alarm screen is kept for the next app open; spec 12 "Taken stops the alarm"). 2.0 / build 11 (27 Dec 2026: optional `SYSTEM_ALERT_WINDOW` so a full-screen reminder opens over the app in use, see 12-reminders; `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`; `Reminder.permissions()` also returns `camera` and `battery`, and `request()` takes `camera` (in-app prompt, then the app's settings page after a permanent denial), `battery` and `overApps`, for the setup screen `/setup`, spec 01). 1.9 / build 10 (27 Dec 2026: app renamed **Veedu**
  (`app_name`, `capacitor.config.ts`), new launcher icon (adaptive: `@drawable/ic_launcher_background`
  indigo gradient + `ic_launcher_foreground` + `ic_launcher_monochrome` for Android 13 themed icons;
  legacy square and round PNGs), the splash icon above, and `ic_stat_veedu` as the reminder
  notification's small icon instead of the system bell; all rendered by `make-icons.mjs`).
  1.8 / build 9 (27 Dec 2026: no native change from 1.7, rebuilt so phones with 1.7 update; the v3 light top needs no APK change because `SystemBarsPlugin` picks dark status icons by luminance). 1.7 / build 8 added reminders (`REMINDERS_BUILD` stays 8, the minimum build for reminders). 1.6 / build 7 was
  (35.7 MB, launch splash until the first paint). 1.5 / build 6 added the
  built-in scanner.
- Once the APK is shared, set `public/app-version.json` `latestBuild` to the new build so installed
  apps show the update banner. (It is still 2.)
- minSdk 29, compile/target SDK 35.

## Rules
- Web changes never need an APK. Only native code, plugins, permissions, icon or Capacitor config
  do.
- Any new Gradle or npm dependency gets the security scan from the global CLAUDE.md first.
- Native errors must reach the web page as a readable reason.

## Testing
- No phone is connected to this PC and no emulator system image is installed, so native code
  is unproven until it runs on a real phone. 1.6 was built and its signature checked (same key as
  1.5, so it installs as an update) but not run. 1.7 (reminders) compiles (`compileReleaseJavaWithJavac`) but was never run: no emulator, not tested on a phone (alarms, lock-screen alarm, boot re-arm, sound picker, permissions pages). The ring service (foreground start from a background alarm, full-screen intent on Android 14, multi-reminder list, notification-settings fallback, timezone re-arm) is likewise untested on a device. Ask the user to test and report the on-screen message.

## Open
- The APK could be about 12 MB smaller by including only ARM CPU types (would drop emulator support).
