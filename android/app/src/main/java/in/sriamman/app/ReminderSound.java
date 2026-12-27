package in.sriamman.app;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;

/** Plays the reminder sound through the alarm volume (alarm, notification tone or the picked file). */
final class ReminderSound {

    private static MediaPlayer player;
    private static final Handler HANDLER = new Handler(Looper.getMainLooper());
    private static final Runnable STOPPER = ReminderSound::stop;

    private ReminderSound() {}

    private static Uri uriFor(Context context, String sound) {
        if ("custom".equals(sound)) {
            String saved = ReminderScheduler.prefs(context).getString(ReminderScheduler.KEY_SOUND_URI, null);
            if (saved != null) return Uri.parse(saved);
        }
        if ("notification".equals(sound)) return RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        Uri alarm = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        return alarm != null ? alarm : RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
    }

    private static MediaPlayer open(Context context, Uri uri, boolean loop) throws java.io.IOException {
        MediaPlayer p = new MediaPlayer();
        try {
            p.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build());
            p.setDataSource(context.getApplicationContext(), uri);
            p.setLooping(loop);
            p.prepare();
        } catch (java.io.IOException | RuntimeException e) {
            p.release();
            throw e;
        }
        return p;
    }

    /** Starts the sound; it stops by itself after maxMs. 'silent' plays nothing. */
    static synchronized void start(Context context, String sound, boolean loop, long maxMs) {
        stop();
        if ("silent".equals(sound)) return;
        MediaPlayer p;
        try {
            p = open(context, uriFor(context, sound), loop);
        } catch (Exception first) {
            // Picked file gone or unreadable: fall back to the default alarm tone.
            try {
                p = open(context, uriFor(context, "alarm"), loop);
            } catch (Exception second) {
                return;
            }
        }
        player = p;
        p.start();
        HANDLER.removeCallbacks(STOPPER);
        HANDLER.postDelayed(STOPPER, maxMs);
    }

    static synchronized void stop() {
        HANDLER.removeCallbacks(STOPPER);
        if (player == null) return;
        try {
            player.stop();
        } catch (IllegalStateException ignored) {
            // already stopped
        }
        player.release();
        player = null;
    }
}
