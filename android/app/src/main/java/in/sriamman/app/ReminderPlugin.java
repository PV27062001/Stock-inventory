package in.sriamman.app;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.PowerManager;
import android.provider.OpenableColumns;
import android.provider.Settings;

import androidx.activity.result.ActivityResult;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * Local plugin: reminders that live on the phone (medicine, milk, power cut).
 * The web app sends the whole list; alarms are set with AlarmManager and survive reboots
 * (see ReminderScheduler, ReminderReceiver, BootReceiver, ReminderAlarmActivity).
 */
@CapacitorPlugin(name = "Reminder")
public class ReminderPlugin extends Plugin {

    private static final int REQ_NOTIFICATIONS = 7301;
    private static final int REQ_CAMERA = 7302;

    /** Replaces every scheduled reminder with the given list. */
    @PluginMethod
    public void schedule(PluginCall call) {
        JSArray arr = call.getArray("list");
        if (arr == null) {
            call.reject("list is missing");
            return;
        }
        List<ReminderItem> next = new ArrayList<>();
        try {
            for (int i = 0; i < arr.length(); i++) next.add(ReminderItem.fromJson(arr.getJSONObject(i)));
        } catch (JSONException e) {
            call.reject("A reminder in the list is not valid");
            return;
        }
        Context c = getContext();
        List<ReminderItem> old = ReminderScheduler.load(c);
        ReminderScheduler.replaceAll(c, next);
        // Done today (Taken in the app, milk saved): stop it ringing, clear its notification and any
        // snooze. Reminders that are gone (e.g. the old one-per-tablet ids) are cleared the same way.
        // On the main thread: the ring service's state belongs to it.
        final List<ReminderItem> clear = new ArrayList<>();
        for (ReminderItem r : next) if (ReminderScheduler.doneToday(r)) clear.add(r);
        for (ReminderItem o : old) if (ReminderScheduler.find(next, o.id) == null) clear.add(o);
        if (!clear.isEmpty()) {
            new android.os.Handler(android.os.Looper.getMainLooper()).post(() -> {
                for (ReminderItem r : clear) ReminderScheduler.clearDone(c, r);
            });
        }
        call.resolve();
    }

    /** Fires the given reminder in 5 seconds. */
    @PluginMethod
    public void test(PluginCall call) {
        JSObject reminder = call.getObject("reminder");
        if (reminder == null) {
            call.reject("reminder is missing");
            return;
        }
        try {
            ReminderItem item = ReminderItem.fromJson(reminder);
            item.at = System.currentTimeMillis() + 5000;
            ReminderScheduler.scheduleOneOff(getContext(), item, "test");
            call.resolve();
        } catch (JSONException e) {
            call.reject("The reminder is not valid");
        }
    }

    @PluginMethod
    public void permissions(PluginCall call) {
        Context c = getContext();
        boolean fullScreen = true;
        if (Build.VERSION.SDK_INT >= 34) {
            fullScreen = c.getSystemService(NotificationManager.class).canUseFullScreenIntent();
        }
        JSObject out = new JSObject();
        out.put("notifications", ReminderScheduler.canPost(c));
        out.put("exactAlarm", ReminderScheduler.canExact(c)); // always allowed below Android 12
        out.put("fullScreen", fullScreen);
        out.put("overApps", Settings.canDrawOverlays(c)); // 2.0+: full screen even while the phone is in use
        // 2.0+, for the first-run setup screen.
        out.put("camera", ContextCompat.checkSelfPermission(c, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED);
        PowerManager pm = c.getSystemService(PowerManager.class);
        out.put("battery", pm != null && pm.isIgnoringBatteryOptimizations(c.getPackageName()));
        call.resolve(out);
    }

    /** Opens the system prompt (notifications) or the settings page (exact alarms, full screen). */
    @PluginMethod
    public void request(PluginCall call) {
        String which = call.getString("which", "");
        Activity activity = getActivity();
        String pkg = "package:" + getContext().getPackageName();
        try {
            if ("notifications".equals(which)) {
                Context c = getContext();
                if (!NotificationManagerCompat.from(c).areNotificationsEnabled()) {
                    // Android 13+ shows the system prompt once or twice; after a permanent denial
                    // (asked before, no rationale left) or below 13, only the settings page works.
                    boolean asked = ReminderScheduler.prefs(c).getBoolean("notifAsked", false);
                    boolean canAsk = Build.VERSION.SDK_INT >= 33 && !(asked
                            && !ActivityCompat.shouldShowRequestPermissionRationale(activity, Manifest.permission.POST_NOTIFICATIONS));
                    if (canAsk) {
                        ReminderScheduler.prefs(c).edit().putBoolean("notifAsked", true).apply();
                        ActivityCompat.requestPermissions(activity,
                                new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIFICATIONS);
                    } else {
                        Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                                .putExtra(Settings.EXTRA_APP_PACKAGE, c.getPackageName());
                        activity.startActivity(i);
                    }
                }
            } else if ("exactAlarm".equals(which)) {
                if (Build.VERSION.SDK_INT >= 31) {
                    activity.startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse(pkg)));
                }
            } else if ("camera".equals(which)) {
                // Asked in the app; after a permanent "Don't allow" only the app's settings page works.
                boolean asked = ReminderScheduler.prefs(getContext()).getBoolean("cameraAsked", false);
                if (!asked || ActivityCompat.shouldShowRequestPermissionRationale(activity, Manifest.permission.CAMERA)) {
                    ReminderScheduler.prefs(getContext()).edit().putBoolean("cameraAsked", true).apply();
                    ActivityCompat.requestPermissions(activity, new String[]{Manifest.permission.CAMERA}, REQ_CAMERA);
                } else {
                    activity.startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse(pkg)));
                }
            } else if ("battery".equals(which)) {
                // Lets reminders ring even when the phone's battery saver would stop the app.
                activity.startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse(pkg)));
            } else if ("overApps".equals(which)) {
                activity.startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse(pkg)));
            } else if ("fullScreen".equals(which)) {
                if (Build.VERSION.SDK_INT >= 34) {
                    activity.startActivity(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse(pkg)));
                }
            } else {
                call.reject("Unknown permission");
                return;
            }
        } catch (RuntimeException e) {
            call.reject("Could not open the settings page");
            return;
        }
        call.resolve();
    }

    /** Lets the person pick an audio file; it is kept as the 'custom' sound. */
    @PluginMethod
    public void pickSound(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("audio/*");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(call, intent, "onPickSound");
    }

    @ActivityCallback
    private void onPickSound(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        Uri uri = data == null ? null : data.getData();
        if (result.getResultCode() != Activity.RESULT_OK || uri == null) {
            call.resolve(new JSObject().put("picked", false));
            return;
        }
        try {
            getContext().getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (SecurityException ignored) {
            // some providers do not offer a persistable grant; the URI may still work for now
        }
        String name = displayName(uri);
        ReminderScheduler.prefs(getContext()).edit()
                .putString(ReminderScheduler.KEY_SOUND_URI, uri.toString())
                .putString(ReminderScheduler.KEY_SOUND_NAME, name)
                .apply();
        call.resolve(new JSObject().put("picked", true).put("name", name));
    }

    private String displayName(Uri uri) {
        try (Cursor c = getContext().getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String n = c.getString(0);
                if (n != null && !n.isEmpty()) return n;
            }
        } catch (RuntimeException ignored) {
            // fall through to the generic name
        }
        return "My music";
    }

    /**
     * Called by MainActivity with the launch / new intent. A tap on a reminder or one of its
     * buttons carries the reminder id, the action id and the url; it becomes a reminderAction
     * event (kept until the page listens, so a cold start gets it too).
     */
    void handleIntent(Intent intent) {
        if (intent == null) return;
        String id = intent.getStringExtra(ReminderScheduler.EXTRA_ID);
        if (id == null) return;
        // MainActivity is exported: only taps from this app's own notifications carry the token, and
        // only paths inside the app are opened.
        String token = intent.getStringExtra(ReminderScheduler.EXTRA_TOKEN);
        intent.removeExtra(ReminderScheduler.EXTRA_TOKEN);
        if (!ReminderScheduler.tapToken(getContext()).equals(token)) return;
        String action = intent.getStringExtra(ReminderScheduler.EXTRA_ACTION);
        String url = intent.getStringExtra(ReminderScheduler.EXTRA_URL);
        int notifId = intent.getIntExtra(ReminderScheduler.EXTRA_NOTIF, 0);
        // Handle once: the same intent comes back after a rotation or a recreate.
        intent.removeExtra(ReminderScheduler.EXTRA_ID);
        intent.removeExtra(ReminderScheduler.EXTRA_ACTION);
        intent.removeExtra(ReminderScheduler.EXTRA_URL);

        ReminderRingService.stop(getContext(), id);
        if (notifId != 0) getContext().getSystemService(NotificationManager.class).cancel(notifId);

        JSObject data = new JSObject();
        data.put("reminderId", id);
        data.put("actionId", action == null || action.isEmpty() ? JSONObject.NULL : action);
        data.put("url", ReminderScheduler.isAppPath(url) ? url : "/");
        notifyListeners("reminderAction", data, true);
    }
}
