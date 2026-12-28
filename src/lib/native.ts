// Helpers for running inside the Android app (Capacitor shell that loads this site).
// The native bridge is injected into the live site by the shell, so these work on the
// deployed web code. In a normal browser every helper falls back to a no-op / web API.

type CapacitorGlobal = { isNativePlatform?: () => boolean };

/** True only inside the Veedu Android app (package in.sriamman.app). */
export const isNativeApp = (): boolean => {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
  return cap?.isNativePlatform?.() === true;
};

export type NotifyPermission = 'granted' | 'denied' | 'default';

const toPermission = (state: string): NotifyPermission =>
  state === 'granted' ? 'granted' : state === 'denied' ? 'denied' : 'default';

/** Notification permission via the Android plugin (the WebView has no Notification API). */
export const checkNativeNotifyPermission = async (): Promise<NotifyPermission> => {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  const { display } = await LocalNotifications.checkPermissions();
  return toPermission(display);
};

export const requestNativeNotifyPermission = async (): Promise<NotifyPermission> => {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  const { display } = await LocalNotifications.requestPermissions();
  return toPermission(display);
};

export const showNativeNotification = async (title: string, body?: string) => {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  await LocalNotifications.schedule({
    // Ids must fit in a 32-bit int.
    notifications: [{ id: Date.now() % 2_000_000_000, title, body: body || '' }],
  });
};

export type SystemBarsStyle = {
  statusColor: string;
  navColor?: string;
  /** Page background, remembered by the APK (1.6+) and shown before the next launch paints. */
  pageColor?: string;
};

/**
 * Colours the Android status / navigation bars (SystemBarsPlugin in the APK), which picks the icon
 * colour itself from what it paints. APKs built before the plugin existed reject the call, which
 * is ignored.
 */
export const setNativeSystemBars = async (style: SystemBarsStyle) => {
  const { registerPlugin } = await import('@capacitor/core');
  const SystemBars = registerPlugin<{ setStyle: (s: SystemBarsStyle) => Promise<void> }>('SystemBars');
  await SystemBars.setStyle(style).catch(() => {});
};

/**
 * Tells the APK (1.6+) the first screen has painted, so it can take down the launch splash.
 * Older APKs reject the unknown method, which is ignored; they drop the splash on their own.
 */
export const setNativePageReady = async () => {
  const { registerPlugin } = await import('@capacitor/core');
  const SystemBars = registerPlugin<{ ready: () => Promise<void> }>('SystemBars');
  await SystemBars.ready().catch(() => {});
};

export type NativeScanResult = { code?: string; typed?: boolean; cancelled?: boolean; error?: string };

/** First APK whose scanner is built in. Older ones depend on a Google download that can fail. */
export const BUILT_IN_SCANNER_BUILD = 6;

/**
 * Scans with the camera screen in the APK (NativeBarcodePlugin). Returns null outside the app. A
 * failure comes back as `error` so the person sees the reason instead of a silent fallback.
 */
export const scanNativeBarcode = async (): Promise<NativeScanResult | null> => {
  if (!isNativeApp()) return null;
  const { registerPlugin } = await import('@capacitor/core');
  const NativeBarcode = registerPlugin<{ scan: () => Promise<NativeScanResult> }>('NativeBarcode');
  return NativeBarcode.scan().catch((e: Error) => ({ error: e?.message || 'The scanner could not start' }));
};

/** The installed APK's versionCode, used to tell the user a newer shell exists. */
export const getNativeBuild = async (): Promise<number | null> => {
  const { App } = await import('@capacitor/app');
  const { build } = await App.getInfo();
  const value = parseInt(build, 10);
  return Number.isNaN(value) ? null : value;
};

// ---- Reminders (ReminderPlugin in the APK, versionCode 8+) -------------------------------------

export type ReminderStyle = 'full' | 'popup';
export type ReminderSound = 'alarm' | 'notification' | 'silent' | 'custom';

export interface NativeReminder {
  id: string;
  kind: 'medicine' | 'milk' | 'power';
  title: string;
  body: string;
  /** Epoch milliseconds of the next time it should fire. */
  at: number;
  repeatDaily: boolean;
  style: ReminderStyle;
  sound: ReminderSound;
  url: string;
  /** At most 2 buttons on the notification and on the full-screen alarm. */
  actions: { id: string; label: string; url: string }[];
  /**
   * Local date (YYYY-MM-DD) on which this reminder is already done (every tablet at this time taken,
   * today's milk saved). APK 2.1+ then stops any ringing, clears its notification and drops a snooze
   * for it; older APKs ignore it (the skipped `at` still stops today's ring).
   */
  doneDate?: string;
}

/** First APK that has the reminder plugin. */
export const REMINDERS_BUILD = 8;

/** `overApps` (APK 2.0+): Display over other apps, so a full-screen reminder opens even while the phone is in use. */
export type ReminderPermissions = {
  notifications: boolean;
  exactAlarm: boolean;
  fullScreen: boolean;
  overApps?: boolean;
  /** APK 2.0+ (setup screen): camera for the barcode scanner, and battery saver not stopping reminders. */
  camera?: boolean;
  battery?: boolean;
};

type ReminderPlugin = {
  schedule: (o: { list: NativeReminder[] }) => Promise<void>;
  test: (o: { reminder: NativeReminder }) => Promise<void>;
  permissions: () => Promise<ReminderPermissions>;
  request: (o: { which: keyof ReminderPermissions }) => Promise<void>;
  pickSound: () => Promise<{ picked: boolean; name?: string }>;
  addListener: (
    event: 'reminderAction',
    cb: (e: { reminderId: string; actionId: string | null; url: string }) => void,
  ) => Promise<{ remove: () => Promise<void> }>;
};

// A Capacitor plugin object answers every property, `then` included, so it must never be the
// value of a promise: `await` would treat it as a promise and wait forever, and no reminder
// update (Taken, a new time, full screen) would ever reach the phone. It is handed out wrapped.
let reminderPlugin: ReminderPlugin | null = null;
const getReminderPlugin = async (): Promise<{ Reminder: ReminderPlugin }> => {
  if (!reminderPlugin) {
    const { registerPlugin } = await import('@capacitor/core');
    reminderPlugin = registerPlugin<ReminderPlugin>('Reminder');
  }
  return { Reminder: reminderPlugin };
};

/** True in the app when the installed APK has the reminder plugin. False in a browser. */
export const remindersAvailable = async (): Promise<boolean> => {
  if (!isNativeApp()) return false;
  const build = await getNativeBuild().catch(() => null);
  return build !== null && build >= REMINDERS_BUILD;
};

/** Replaces every reminder on the phone with this list. */
export const scheduleReminders = async (list: NativeReminder[]): Promise<void> => {
  if (!(await remindersAvailable())) return;
  const { Reminder } = await getReminderPlugin();
  await Reminder.schedule({ list });
};

/** Fires the reminder on the phone in about 5 seconds. */
export const testReminder = async (r: NativeReminder): Promise<void> => {
  if (!(await remindersAvailable())) return;
  const { Reminder } = await getReminderPlugin();
  await Reminder.test({ reminder: r });
};

export const reminderPermissions = async (): Promise<ReminderPermissions> => {
  const none: ReminderPermissions = { notifications: false, exactAlarm: false, fullScreen: false };
  if (!(await remindersAvailable())) return none;
  const { Reminder } = await getReminderPlugin();
  return Reminder.permissions().catch(() => none);
};

/** Opens the system prompt or settings page for one permission. */
export const requestReminderPermission = async (which: keyof ReminderPermissions): Promise<void> => {
  if (!(await remindersAvailable())) return;
  const { Reminder } = await getReminderPlugin();
  await Reminder.request({ which });
};

/** Lets the person choose a sound file; null when cancelled or outside the app. */
export const pickReminderSound = async (): Promise<{ name: string } | null> => {
  if (!(await remindersAvailable())) return null;
  const { Reminder } = await getReminderPlugin();
  const r = await Reminder.pickSound().catch(() => null);
  return r && r.picked ? { name: r.name || 'My music' } : null;
};

/**
 * Called when the person taps a reminder or one of its buttons (also for a tap that started the
 * app). Returns a function that stops listening. No-op outside the app.
 */
export const onReminderAction = (
  cb: (e: { reminderId: string; actionId: string | null; url: string }) => void,
): (() => void) => {
  let removed = false;
  let handle: { remove: () => Promise<void> } | null = null;
  void (async () => {
    if (!(await remindersAvailable())) return;
    const { Reminder } = await getReminderPlugin();
    const h = await Reminder.addListener('reminderAction', cb);
    if (removed) void h.remove();
    else handle = h;
  })().catch(() => {});
  return () => {
    removed = true;
    if (handle) void handle.remove();
  };
};
