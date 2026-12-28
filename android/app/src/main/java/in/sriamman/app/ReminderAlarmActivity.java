package in.sriamman.app;

import android.app.Activity;
import android.app.KeyguardManager;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.text.format.DateFormat;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import java.util.ArrayList;
import java.util.Date;
import java.util.Iterator;
import java.util.List;

/**
 * Full-screen alarm for 'full' reminders: shows over the lock screen and turns the screen on. It
 * lists every reminder still waiting (a second one adds to the list, it does not replace the
 * first), each with its own actions, Snooze and Dismiss. The sound and vibration belong to
 * ReminderRingService; this screen only silences it as reminders are handled. Calm layout: dark
 * neutral background, white text, large type, big buttons.
 */
public class ReminderAlarmActivity extends Activity {

    private static final long SNOOZE_MS = 10 * 60_000;

    private final List<ReminderItem> pending = new ArrayList<>();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setShowWhenLocked(true);
        setTurnScreenOn(true);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (!add(getIntent()) || pending.isEmpty()) {
            finish();
            return;
        }
        build();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (add(intent)) build();
    }

    /** Adds (or replaces, by id) the reminder carried by the intent. */
    private boolean add(Intent intent) {
        String json = intent == null ? null : intent.getStringExtra(ReminderScheduler.EXTRA_JSON);
        ReminderItem item = json == null ? null : ReminderItem.fromJsonString(json);
        if (item == null) return false;
        for (Iterator<ReminderItem> it = pending.iterator(); it.hasNext();) {
            if (it.next().id.equals(item.id)) it.remove();
        }
        pending.add(item);
        return true;
    }

    // ---- buttons -------------------------------------------------------------------------

    /** Silences this reminder (the service stops when it was the last) and clears its notification. */
    private void handled(ReminderItem item) {
        ReminderRingService.stop(this, item.id);
        getSystemService(NotificationManager.class).cancel(item.notificationId());
        pending.remove(item);
    }

    private void afterHandled() {
        if (pending.isEmpty()) finish(); else build();
    }

    private void runAction(ReminderItem item, ReminderItem.Action action) {
        handled(item);
        final Intent open = ReminderScheduler.appIntent(this, item, action);
        KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
        if (km != null && km.isKeyguardLocked()) {
            km.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() {
                @Override
                public void onDismissSucceeded() {
                    startActivity(open);
                    afterHandled();
                }

                @Override
                public void onDismissCancelled() {
                    // Stays locked: keep the action (e.g. Taken) so it is recorded when the app next opens.
                    ReminderScheduler.savePendingOpen(ReminderAlarmActivity.this, open);
                    afterHandled();
                }
            });
        } else {
            startActivity(open);
            afterHandled();
        }
    }

    private void snooze(ReminderItem item) {
        ReminderItem again = item.copy();
        again.at = System.currentTimeMillis() + SNOOZE_MS;
        handled(item);
        ReminderScheduler.scheduleOneOff(this, again, "snooze");
        afterHandled();
    }

    private void dismiss(ReminderItem item) {
        handled(item);
        afterHandled();
    }

    // ---- layout (code only, no resource files) -------------------------------------------

    private int dp(int v) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()));
    }

    private TextView text(String s, int sp, boolean bold, int color) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        t.setGravity(Gravity.CENTER);
        if (bold) t.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        return t;
    }

    private Button button(String label, boolean filled, View.OnClickListener click) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        b.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        b.setTextColor(filled ? Color.parseColor("#121212") : Color.WHITE);
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(14));
        if (filled) {
            bg.setColor(Color.WHITE);
        } else {
            bg.setColor(Color.parseColor("#262626"));
            bg.setStroke(dp(1), Color.parseColor("#4A4A4A"));
        }
        b.setBackground(bg);
        b.setMinHeight(dp(64));
        b.setMinimumHeight(dp(64));
        b.setOnClickListener(click);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(12);
        b.setLayoutParams(lp);
        return b;
    }

    private void build() {
        int bgColor = Color.parseColor("#121212");
        int muted = Color.parseColor("#B8B8B8");

        LinearLayout column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        column.setGravity(Gravity.CENTER_HORIZONTAL);
        column.setPadding(dp(24), dp(24), dp(24), dp(24));

        for (int n = 0; n < pending.size(); n++) {
            final ReminderItem item = pending.get(n);
            if (n > 0) {
                View rule = new View(this);
                rule.setBackgroundColor(Color.parseColor("#3A3A3A"));
                LinearLayout.LayoutParams rp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(1));
                rp.topMargin = dp(28);
                rp.bottomMargin = dp(28);
                column.addView(rule, rp);
            }
            TextView time = text(DateFormat.getTimeFormat(this).format(new Date(item.at)), 22, false, muted);
            TextView title = text(item.title, 34, true, Color.WHITE);
            title.setPadding(0, dp(16), 0, 0);
            column.addView(time);
            column.addView(title);
            if (!item.body.isEmpty()) {
                TextView body = text(item.body, 22, false, Color.WHITE);
                body.setPadding(0, dp(12), 0, 0);
                column.addView(body);
            }
            View spacer = new View(this);
            column.addView(spacer, new LinearLayout.LayoutParams(1, dp(20)));
            for (int i = 0; i < item.actions.size(); i++) {
                final ReminderItem.Action a = item.actions.get(i);
                column.addView(button(a.label, i == 0, v -> runAction(item, a)));
            }
            column.addView(button("Snooze 10 min", false, v -> snooze(item)));
            column.addView(button("Dismiss", false, v -> dismiss(item)));
        }

        // Centre the content when it is short; let it scroll when the screen is small.
        FrameWrap wrap = new FrameWrap(this);
        wrap.addView(column);
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setBackgroundColor(bgColor);
        scroll.addView(wrap, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(scroll);

        // Edge-to-edge on target SDK 35: keep everything clear of the bars and the cutout.
        ViewCompat.setOnApplyWindowInsetsListener(scroll, (v, windowInsets) -> {
            Insets bars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(scroll);
    }

    /** Vertical-centre container for the column (fills the scroll view, centres its child). */
    private static final class FrameWrap extends LinearLayout {
        FrameWrap(Context context) {
            super(context);
            setOrientation(VERTICAL);
            setGravity(Gravity.CENTER_VERTICAL);
        }
    }
}
