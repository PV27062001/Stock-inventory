package in.sriamman.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import java.util.List;

/** Fires when a reminder's alarm goes off: posts the notification, then books the next day. */
public class ReminderReceiver extends BroadcastReceiver {

    private static final long EARLY_MS = 60_000;

    @Override
    public void onReceive(Context context, Intent intent) {
        String json = intent.getStringExtra(ReminderScheduler.EXTRA_JSON);
        String id = intent.getStringExtra(ReminderScheduler.EXTRA_ID);
        if (json != null) {
            // Test or snooze: a one-off carried in the intent, not in the stored list. A snooze of a
            // reminder that has been done since (Taken in the app) stays quiet.
            ReminderItem one = ReminderItem.fromJsonString(json);
            if (one != null && !ReminderScheduler.doneToday(ReminderScheduler.find(ReminderScheduler.load(context), one.id))) {
                ReminderScheduler.fire(context, one);
            }
            return;
        }
        if (id == null) return;
        List<ReminderItem> list = ReminderScheduler.load(context);
        ReminderItem fired = null;
        for (ReminderItem r : list) if (r.id.equals(id)) fired = r;
        if (fired == null) return;

        // Already done today (the web marks it doneDate): never ring, just book the next day.
        if (!ReminderScheduler.doneToday(fired)) ReminderScheduler.fire(context, fired.copy());

        if (fired.repeatDaily) {
            // An alarm can land a little early: move past now + 1 min so it does not ring twice.
            ReminderScheduler.advance(fired, System.currentTimeMillis() + EARLY_MS);
        } else {
            list.remove(fired);
        }
        ReminderScheduler.save(context, list);
        ReminderScheduler.scheduleAll(context);
    }
}
