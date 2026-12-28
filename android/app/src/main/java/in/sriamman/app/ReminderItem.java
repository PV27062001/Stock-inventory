package in.sriamman.app;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;

/** One scheduled reminder, as sent by the web app (see native.ts NativeReminder). */
final class ReminderItem {

    static final class Action {
        final String id;
        final String label;
        final String url;

        Action(String id, String label, String url) {
            this.id = id;
            this.label = label;
            this.url = url;
        }
    }

    String id = "";
    String kind = "";
    String title = "";
    String body = "";
    long at;
    boolean repeatDaily;
    /** Local clock time of a daily reminder, kept so a time-zone change can re-aim it (-1 = unknown). */
    int hour = -1;
    int minute = -1;
    String style = "popup";
    String sound = "notification";
    String url = "/";
    /** Local date (yyyy-MM-dd) this reminder is already done (all tablets taken, milk saved), or "". */
    String doneDate = "";
    final List<Action> actions = new ArrayList<>();

    boolean isFull() {
        return "full".equals(style);
    }

    int notificationId() {
        return id.hashCode();
    }

    static ReminderItem fromJson(JSONObject o) throws JSONException {
        ReminderItem r = new ReminderItem();
        r.id = o.getString("id");
        r.kind = o.optString("kind", "");
        r.title = o.optString("title", "");
        r.body = o.optString("body", "");
        r.at = o.getLong("at");
        r.repeatDaily = o.optBoolean("repeatDaily", false);
        if (r.repeatDaily) {
            if (o.has("hh") && o.has("mm")) {
                r.hour = o.optInt("hh", -1);
                r.minute = o.optInt("mm", -1);
            } else {
                Calendar c = Calendar.getInstance();
                c.setTimeInMillis(r.at);
                r.hour = c.get(Calendar.HOUR_OF_DAY);
                r.minute = c.get(Calendar.MINUTE);
            }
        }
        r.style = o.optString("style", "popup");
        r.sound = o.optString("sound", "notification");
        r.url = o.optString("url", "/");
        r.doneDate = o.optString("doneDate", "");
        JSONArray acts = o.optJSONArray("actions");
        if (acts != null) {
            for (int i = 0; i < acts.length() && i < 2; i++) {
                JSONObject a = acts.getJSONObject(i);
                r.actions.add(new Action(a.optString("id"), a.optString("label"), a.optString("url", r.url)));
            }
        }
        return r;
    }

    static ReminderItem fromJsonString(String json) {
        try {
            return fromJson(new JSONObject(json));
        } catch (JSONException e) {
            return null;
        }
    }

    JSONObject toJson() {
        try {
            JSONObject o = new JSONObject();
            o.put("id", id);
            o.put("kind", kind);
            o.put("title", title);
            o.put("body", body);
            o.put("at", at);
            o.put("repeatDaily", repeatDaily);
            if (hour >= 0 && minute >= 0) {
                o.put("hh", hour);
                o.put("mm", minute);
            }
            o.put("style", style);
            o.put("sound", sound);
            o.put("url", url);
            if (!doneDate.isEmpty()) o.put("doneDate", doneDate);
            JSONArray acts = new JSONArray();
            for (Action a : actions) {
                JSONObject ao = new JSONObject();
                ao.put("id", a.id);
                ao.put("label", a.label);
                ao.put("url", a.url);
                acts.put(ao);
            }
            o.put("actions", acts);
            return o;
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    ReminderItem copy() {
        return fromJsonString(toJson().toString());
    }
}
