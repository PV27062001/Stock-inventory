package in.sriamman.app;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;

import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Foreground service that rings a reminder. It exists so the sound and vibration do not depend on
 * the alarm screen opening (it will not when the phone is in use, or when full-screen intents are
 * not allowed) and so the process is not killed while the sound plays.
 *
 * It posts the reminder notification as its foreground notification, plays the sound (looping for
 * 'full' style, up to one minute), vibrates, and stops when every active reminder is dismissed,
 * snoozed or opened, or when the time is up (the notifications then stay, silent and swipeable).
 */
public class ReminderRingService extends Service {

    static final String ACTION_RING = "in.sriamman.app.RING";
    static final String ACTION_STOP = "in.sriamman.app.STOP_RING";

    private static final long RING_MS = 60_000;
    private static final long SHORT_MS = 20_000;

    /** The running instance, touched on the main thread only (null when the service is not up). */
    private static ReminderRingService instance;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Map<String, ReminderItem> active = new LinkedHashMap<>();
    private String foregroundId;

    // ---- entry points used by the rest of the app (main thread) -----------------------------

    /** Stops the ring for one reminder (id) or for all (null), and clears its notification. */
    static void stop(Context context, String id) {
        ReminderRingService s = instance;
        if (s != null) {
            if (id == null) s.shutdown(); else s.removeItem(id);
            return;
        }
        ReminderSound.stop();
        if (id != null) {
            context.getSystemService(NotificationManager.class).cancel(id.hashCode());
        }
    }

    static Intent stopIntent(Context context, String id) {
        Intent i = new Intent(context, ReminderRingService.class);
        i.setAction(ACTION_STOP);
        i.putExtra(ReminderScheduler.EXTRA_ID, id);
        // Data keeps each reminder's PendingIntent distinct.
        i.setData(android.net.Uri.parse("reminder-stop://" + android.net.Uri.encode(id)));
        return i;
    }

    // ---- lifecycle ----------------------------------------------------------------------------

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        quiet();
        if (instance == this) instance = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (ACTION_STOP.equals(action)) {
            String id = intent.getStringExtra(ReminderScheduler.EXTRA_ID);
            if (id == null) shutdown(); else removeItem(id);
            if (active.isEmpty()) stopSelf();
            return START_NOT_STICKY;
        }
        String json = intent == null ? null : intent.getStringExtra(ReminderScheduler.EXTRA_JSON);
        ReminderItem item = json == null ? null : ReminderItem.fromJsonString(json);
        if (item == null) {
            // Started as a foreground service, so it must still call startForeground before it ends.
            if (foregroundId == null) {
                Notification n = new NotificationCompat.Builder(this, ReminderScheduler.CH_SILENT)
                        .setSmallIcon(R.drawable.ic_stat_veedu).setContentTitle("Reminder").build();
                ReminderScheduler.ensureChannelsFor(this);
                startForegroundCompat(item == null ? 1 : item.notificationId(), n);
                foregroundId = "";
            }
            shutdown();
            return START_NOT_STICKY;
        }
        ring(item);
        return START_NOT_STICKY;
    }

    // ---- ringing ------------------------------------------------------------------------------

    /** Starts in the foreground; if Android refuses (background start limits), the notification is still shown. */
    private void startForegroundCompat(int notifId, Notification n) {
        try {
            ServiceCompat.startForeground(this, notifId, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } catch (RuntimeException e) {
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) nm.notify(notifId, n);
        }
    }

    private void ring(ReminderItem item) {
        ReminderScheduler.ensureChannelsFor(this);
        active.put(item.id, item);
        Notification n = ReminderScheduler.buildNotification(this, item, true, true);
        if (foregroundId == null) {
            startForegroundCompat(item.notificationId(), n);
            foregroundId = item.id;
        } else {
            getSystemService(NotificationManager.class).notify(item.notificationId(), n);
        }
        boolean full = item.isFull();
        // Android turns a full-screen intent into a pop-up while the phone is unlocked and in use.
        // With "Display over other apps" allowed, open the alarm screen straight away instead.
        if (full && android.provider.Settings.canDrawOverlays(this)) {
            try {
                Intent screen = new Intent(this, ReminderAlarmActivity.class);
                screen.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                screen.putExtra(ReminderScheduler.EXTRA_JSON, item.toJson().toString());
                startActivity(screen);
            } catch (RuntimeException e) {
                // The notification (with its full-screen intent) is still there.
            }
        }
        long ms = full ? RING_MS : SHORT_MS;
        ReminderSound.start(this, item.sound, full, ms);
        if (full && !"silent".equals(item.sound)) vibrate();
        handler.removeCallbacksAndMessages(null);
        handler.postDelayed(this::timeUp, ms);
    }

    private void vibrate() {
        Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        if (v == null || !v.hasVibrator()) return;
        AudioAttributes attrs = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build();
        v.vibrate(VibrationEffect.createWaveform(new long[]{0, 700, 500}, 0), attrs);
    }

    private void quiet() {
        ReminderSound.stop();
        Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        if (v != null) v.cancel();
    }

    /** Sound and vibration are done: leave the notifications as plain, swipeable ones and end. */
    private void timeUp() {
        quiet();
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_DETACH);
        NotificationManager nm = getSystemService(NotificationManager.class);
        for (ReminderItem item : new ArrayList<>(active.values())) {
            nm.notify(item.notificationId(), ReminderScheduler.buildNotification(this, item, false, false));
        }
        active.clear();
        foregroundId = null;
        stopSelf();
    }

    /** One reminder handled (dismissed, snoozed, opened): drop it, and end when none is left. */
    private void removeItem(String id) {
        ReminderItem gone = active.remove(id);
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (active.isEmpty()) {
            shutdown();
            nm.cancel(id.hashCode());
            return;
        }
        if (id.equals(foregroundId)) {
            // Hand the foreground role to another reminder before clearing this one.
            ReminderItem next = active.values().iterator().next();
            startForegroundCompat(next.notificationId(),
                    ReminderScheduler.buildNotification(this, next, true, true));
            foregroundId = next.id;
        }
        nm.cancel(gone == null ? id.hashCode() : gone.notificationId());
    }

    private void shutdown() {
        handler.removeCallbacksAndMessages(null);
        quiet();
        NotificationManager nm = getSystemService(NotificationManager.class);
        for (ReminderItem item : active.values()) nm.cancel(item.notificationId());
        active.clear();
        foregroundId = null;
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        stopSelf();
    }
}
