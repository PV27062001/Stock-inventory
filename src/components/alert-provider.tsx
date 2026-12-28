'use client';

/**
 * Pass-through. Reminders are native alarms (ReminderSync, spec 12) and low-stock is handled once a
 * day by NotificationWatcher. An earlier version of this provider fired a browser notification for
 * every medicine time whenever the inventory changed, so buying stock in the Stock module popped a
 * "take your dose" notification. That firing was removed; this stays only so the layout tree is
 * unchanged.
 */
export function AlertProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
