package in.sriamman.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONArray;
import org.json.JSONException;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;

/**
 * Persists the reminder list (SharedPreferences), sets the alarms and posts the notifications.
 * Used by ReminderPlugin, ReminderReceiver, BootReceiver and ReminderAlarmActivity.
 */
final class ReminderScheduler {

    private static final String PREFS = "reminders";
    private static final String KEY_LIST = "list";
    static final String KEY_SOUND_URI = "sound_uri";
    static final String KEY_SOUND_NAME = "sound_name";

    static final String EXTRA_ID = "reminder_id";
    static final String EXTRA_ACTION = "action_id";
    static final String EXTRA_URL = "url";
    static final String EXTRA_NOTIF = "notif_id";
    /** Secret made on this phone; only the app's own notification taps carry it (MainActivity is exported). */
    static final String EXTRA_TOKEN = "token";
    private static final String KEY_TOKEN = "tapToken";

    static String tapToken(Context context) {
        String t = prefs(context).getString(KEY_TOKEN, null);
        if (t == null) {
            t = java.util.UUID.randomUUID().toString();
            prefs(context).edit().putString(KEY_TOKEN, t).apply();
        }
        return t;
    }

    /** Only a path inside the web app: "/x", never "//host", "https:" or "javascript:". */
    static boolean isAppPath(String url) {
        return url != null && url.startsWith("/") && !url.startsWith("//") && !url.contains("\\");
    }
    static final String EXTRA_JSON = "json";

    static final String CH_FULL = "rem_full_v1";
    static final String CH_ALARM = "rem_alarm_v1";
    static final String CH_NOTIF = "rem_notif_v1";
    static final String CH_SILENT = "rem_silent_v1";

    private ReminderScheduler() {}

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    // ---- storage -------------------------------------------------------------------------

    static List<ReminderItem> load(Context context) {
        List<ReminderItem> out = new ArrayList<>();
        String raw = prefs(context).getString(KEY_LIST, "[]");
        try {
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) out.add(ReminderItem.fromJson(arr.getJSONObject(i)));
        } catch (JSONException ignored) {
            // corrupt list: treat as empty
        }
        return out;
    }

    static void save(Context context, List<ReminderItem> list) {
        JSONArray arr = new JSONArray();
        for (ReminderItem r : list) arr.put(r.toJson());
        prefs(context).edit().putString(KEY_LIST, arr.toString()).apply();
    }

    // ---- alarms --------------------------------------------------------------------------

    private static PendingIntent alarmIntent(Context context, ReminderItem item, String tag, boolean embedJson) {
        Intent intent = new Intent(context, ReminderReceiver.class);
        // Data makes each reminder's PendingIntent unique (extras are ignored when matching).
        intent.setData(Uri.parse("reminder://" + tag + "/" + Uri.encode(item.id)));
        intent.putExtra(EXTRA_ID, item.id);
        if (embedJson) intent.putExtra(EXTRA_JSON, item.toJson().toString());
        return PendingIntent.getBroadcast(context, item.id.hashCode(), intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent openAppIntent(Context context) {
        Intent launch = new Intent(context, MainActivity.class);
        launch.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(context, 0, launch, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Exact alarms need a permission from Android 12 (API 31); before that they are always allowed. */
    static boolean canExact(Context context) {
        if (Build.VERSION.SDK_INT < 31) return true;
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        return am.canScheduleExactAlarms();
    }

    private static void setAlarm(Context context, ReminderItem item, String tag, boolean embedJson) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pi = alarmIntent(context, item, tag, embedJson);
        try {
            if (canExact(context)) {
                am.setAlarmClock(new AlarmManager.AlarmClockInfo(item.at, openAppIntent(context)), pi);
            } else {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, item.at, pi);
            }
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, item.at, pi);
        }
    }

    static void cancelAlarm(Context context, ReminderItem item) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        am.cancel(alarmIntent(context, item, "list", false));
    }

    /**
     * Moves a daily reminder to its next occurrence strictly after the given time. It keeps the
     * stored local clock time (hour and minute) so a time-zone or DST change still rings at the
     * same wall-clock time; calendar days are added, not 24 h blocks.
     */
    static void advance(ReminderItem item, long after) {
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(item.hour >= 0 ? after : item.at);
        if (item.hour >= 0) {
            c.set(Calendar.HOUR_OF_DAY, item.hour);
            c.set(Calendar.MINUTE, item.minute);
            c.set(Calendar.SECOND, 0);
            c.set(Calendar.MILLISECOND, 0);
        }
        while (c.getTimeInMillis() <= after) c.add(Calendar.DAY_OF_YEAR, 1);
        item.at = c.getTimeInMillis();
    }

    private static boolean clockChanged(ReminderItem r) {
        if (r.hour < 0) return false;
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(r.at);
        return c.get(Calendar.HOUR_OF_DAY) != r.hour || c.get(Calendar.MINUTE) != r.minute;
    }

    /**
     * Sets an alarm for every stored reminder that is still ahead. Daily ones roll forward, and are
     * re-aimed at their stored local time after a boot, time change or time-zone change.
     */
    static void scheduleAll(Context context) {
        List<ReminderItem> list = load(context);
        List<ReminderItem> keep = new ArrayList<>();
        long now = System.currentTimeMillis();
        for (ReminderItem r : list) {
            if (r.repeatDaily) {
                if (r.at <= now || clockChanged(r)) advance(r, now);
            } else if (r.at <= now) {
                continue;
            }
            keep.add(r);
            setAlarm(context, r, "list", false);
        }
        save(context, keep);
    }

    /** Today's local date as the web sends it in doneDate. */
    static String today() {
        return new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(new java.util.Date());
    }

    /** Done today: every tablet at this time taken, or today's milk saved. */
    static boolean doneToday(ReminderItem r) {
        return r != null && today().equals(r.doneDate);
    }

    static ReminderItem find(List<ReminderItem> list, String id) {
        for (ReminderItem r : list) if (r.id.equals(id)) return r;
        return null;
    }

    /** Drops a pending snooze for this reminder, if any. */
    static void cancelSnooze(Context context, ReminderItem item) {
        Intent intent = new Intent(context, ReminderReceiver.class);
        intent.setData(Uri.parse("reminder://snooze/" + Uri.encode(item.id)));
        PendingIntent pi = PendingIntent.getBroadcast(context, item.id.hashCode(), intent,
                PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
        if (pi == null) return;
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(pi);
        pi.cancel();
    }

    /**
     * Clears everything still around for a reminder that is done (or gone): its ringing, its
     * notification and any snooze. Call only while the app is in front (it may stop the ring service).
     */
    static void clearDone(Context context, ReminderItem item) {
        ReminderRingService.stop(context, item.id);
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        if (nm != null) nm.cancel(item.notificationId());
        cancelSnooze(context, item);
    }

    private static final String KEY_PENDING_OPEN = "pendingOpen";
    private static final String KEY_PENDING_DAY = "pendingOpenDay";
    private static final String KEY_PENDING_AT = "pendingOpenAt";
    private static final long PENDING_MAX_MS = 6L * 60 * 60 * 1000;

    /** A Taken (or other action) tapped on the locked alarm screen whose unlock was cancelled. */
    static void savePendingOpen(Context context, Intent open) {
        prefs(context).edit()
                .putString(KEY_PENDING_OPEN, open.toUri(Intent.URI_INTENT_SCHEME))
                .putString(KEY_PENDING_DAY, today())
                .putLong(KEY_PENDING_AT, System.currentTimeMillis())
                .apply();
    }

    /**
     * Takes the kept action once (MainActivity hands it to the page when the app opens). Only on the
     * same day and within 6 hours: a Taken must never be recorded for another day.
     */
    static Intent takePendingOpen(Context context) {
        SharedPreferences p = prefs(context);
        String s = p.getString(KEY_PENDING_OPEN, null);
        if (s == null) return null;
        String day = p.getString(KEY_PENDING_DAY, "");
        long at = p.getLong(KEY_PENDING_AT, 0);
        p.edit().remove(KEY_PENDING_OPEN).remove(KEY_PENDING_DAY).remove(KEY_PENDING_AT).apply();
        if (!today().equals(day) || System.currentTimeMillis() - at > PENDING_MAX_MS) return null;
        try {
            return Intent.parseUri(s, Intent.URI_INTENT_SCHEME);
        } catch (java.net.URISyntaxException e) {
            return null;
        }
    }

    /** Replaces everything: cancels the old alarms, stores the new list, sets the new alarms. */
    static void replaceAll(Context context, List<ReminderItem> next) {
        for (ReminderItem old : load(context)) cancelAlarm(context, old);
        save(context, next);
        scheduleAll(context);
    }

    /** One-off alarm outside the stored list (test, snooze). */
    static void scheduleOneOff(Context context, ReminderItem item, String tag) {
        item.repeatDaily = false;
        setAlarm(context, item, tag, true);
    }

    // ---- notifications -------------------------------------------------------------------

    static boolean canPost(Context context) {
        return Build.VERSION.SDK_INT < 33
                || ContextCompat.checkSelfPermission(context, "android.permission.POST_NOTIFICATIONS") == PackageManager.PERMISSION_GRANTED;
    }

    static void ensureChannelsFor(Context context) {
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        // Channels fix their sound, so there is one per kind. The ring service plays its own sound,
        // so what it posts uses a silent channel.
        nm.createNotificationChannel(channel(CH_FULL, "Alarm reminders", null, false, null));
        nm.createNotificationChannel(channel(CH_SILENT, "Silent reminders", null, false, null));
        AudioAttributes alarmAttrs = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build();
        nm.createNotificationChannel(channel(CH_ALARM, "Reminders with alarm sound",
                RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM), true, alarmAttrs));
        nm.createNotificationChannel(channel(CH_NOTIF, "Reminders",
                RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), true,
                new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build()));
    }

    private static NotificationChannel channel(String id, String name, Uri sound, boolean vibrate, AudioAttributes attrs) {
        NotificationChannel ch = new NotificationChannel(id, name, NotificationManager.IMPORTANCE_HIGH);
        ch.setSound(sound, attrs);
        ch.enableVibration(vibrate);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        return ch;
    }

    /** Intent that opens the app for a tap or action (the alarm screen uses it too). */
    static Intent appIntent(Context context, ReminderItem item, ReminderItem.Action action) {
        Intent i = new Intent(context, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        i.putExtra(EXTRA_ID, item.id);
        i.putExtra(EXTRA_ACTION, action == null ? "" : action.id);
        i.putExtra(EXTRA_URL, action == null ? item.url : action.url);
        i.putExtra(EXTRA_NOTIF, item.notificationId());
        i.putExtra(EXTRA_TOKEN, tapToken(context));
        return i;
    }

    private static PendingIntent tapIntent(Context context, ReminderItem item, ReminderItem.Action action, int slot) {
        return PendingIntent.getActivity(context, item.notificationId() * 4 + slot, appIntent(context, item, action),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /**
     * Builds the reminder notification. viaService: the ring service plays the sound (silent
     * channel); ongoing: it is the service's foreground notification (a Dismiss action replaces
     * swiping).
     */
    static Notification buildNotification(Context context, ReminderItem item, boolean viaService, boolean ongoing) {
        String channel;
        if (viaService) channel = item.isFull() ? CH_FULL : CH_SILENT;
        else if ("alarm".equals(item.sound)) channel = CH_ALARM;
        else if ("notification".equals(item.sound)) channel = CH_NOTIF;
        else channel = CH_SILENT; // silent, or custom (a channel cannot take a file)

        String text = item.body.isEmpty() ? item.title : item.body;
        NotificationCompat.Builder b = new NotificationCompat.Builder(context, channel)
                .setSmallIcon(R.drawable.ic_stat_veedu)
                .setContentTitle(item.title)
                .setContentText(text)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
                .setWhen(item.at)
                .setShowWhen(true)
                .setAutoCancel(true)
                .setOngoing(ongoing)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(item.isFull() ? NotificationCompat.CATEGORY_ALARM : NotificationCompat.CATEGORY_REMINDER)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setContentIntent(tapIntent(context, item, null, 0));
        // Swiping it away (or Dismiss) must also silence the ring.
        PendingIntent stop = PendingIntent.getService(context, 0, ReminderRingService.stopIntent(context, item.id),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        b.setDeleteIntent(stop);
        for (int i = 0; i < item.actions.size(); i++) {
            ReminderItem.Action a = item.actions.get(i);
            b.addAction(0, a.label, tapIntent(context, item, a, i + 1));
        }
        if (ongoing && item.actions.size() < 3) b.addAction(0, "Dismiss", stop);
        if (item.isFull()) {
            Intent full = new Intent(context, ReminderAlarmActivity.class);
            full.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            full.putExtra(EXTRA_JSON, item.toJson().toString());
            b.setFullScreenIntent(PendingIntent.getActivity(context, item.notificationId() * 4 + 3, full,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE), true);
        }
        return b.build();
    }

    /**
     * A reminder has fired. Full-screen reminders and custom sounds go through the foreground ring
     * service (sound, vibration and the notification, independent of the alarm screen). If that
     * cannot start, it falls back to a plain notification.
     */
    static void fire(Context context, ReminderItem item) {
        if (!canPost(context)) return;
        if (item.isFull() || "custom".equals(item.sound)) {
            try {
                Intent i = new Intent(context, ReminderRingService.class);
                i.setAction(ReminderRingService.ACTION_RING);
                i.putExtra(EXTRA_JSON, item.toJson().toString());
                ContextCompat.startForegroundService(context, i);
                return;
            } catch (RuntimeException e) {
                // not allowed to start a foreground service right now: plain notification below
            }
        }
        show(context, item);
    }

    /** Plain notification (the channel plays the sound). */
    static void show(Context context, ReminderItem item) {
        if (!canPost(context)) return;
        ensureChannelsFor(context);
        context.getSystemService(NotificationManager.class)
                .notify(item.notificationId(), buildNotification(context, item, false, false));
        if (!item.isFull() && "custom".equals(item.sound)) {
            ReminderSound.start(context, "custom", false, 20_000);
        }
    }
}
