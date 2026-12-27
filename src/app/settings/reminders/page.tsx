'use client';

import { useCallback, useEffect, useState } from 'react';
import { withAuth } from '@/components/Auth/with-auth';
import { pill } from '@/components/apps/shared';
import { PageHeader } from '@/components/ui/page-header';
import { Switch } from '@/components/ui/switch';
import {
  pickReminderSound,
  reminderPermissions,
  remindersAvailable,
  requestReminderPermission,
  testReminder,
  type NativeReminder,
  type ReminderPermissions,
  type ReminderSound,
  type ReminderStyle,
} from '@/lib/native';
import {
  DEFAULT_REMINDER_SETTINGS,
  loadReminderSettings,
  saveReminderSettings,
  type MedicineReminder,
  type ReminderSettings,
  type TimedReminder,
} from '@/lib/reminders';
import { logger } from '@/lib/logger';

type Kind = keyof ReminderSettings;

const SOUNDS: { id: ReminderSound; en: string; ta: string }[] = [
  { id: 'alarm', en: 'Alarm', ta: 'அலாரம்' },
  { id: 'notification', en: 'Notification', ta: 'அறிவிப்பு' },
  { id: 'silent', en: 'Silent', ta: 'ஒலி இல்லை' },
  { id: 'custom', en: 'My music', ta: 'என் இசை' },
];

type Card = {
  kind: Kind;
  en: string;
  ta: string;
  hint: string;
  sample: Pick<NativeReminder, 'id' | 'kind' | 'title' | 'body' | 'url' | 'actions'>;
};

const CARDS: Card[] = [
  {
    kind: 'medicine',
    en: 'Medicine doses',
    ta: 'மருந்து நேரம்',
    hint: 'Rings at each dose time you set on the medicine.',
    sample: {
      id: 'test-medicine',
      kind: 'medicine',
      title: 'Medicine',
      body: '1 tablet · after food',
      url: '/medicines',
      actions: [{ id: 'taken', label: 'Taken', url: '/medicines' }],
    },
  },
  {
    kind: 'milk',
    en: 'Milk entry',
    ta: 'பால் பதிவு',
    hint: 'Every day, to save the usual amount in one tap.',
    sample: {
      id: 'test-milk',
      kind: 'milk',
      title: 'Milk',
      body: 'Tap to save the usual litres',
      url: '/milk',
      actions: [{ id: 'save', label: 'Save milk', url: '/milk?add=default' }],
    },
  },
  {
    kind: 'power',
    en: 'Power cut in my area',
    ta: 'என் பகுதி மின்தடை',
    hint: 'The evening before a planned cut in your area.',
    sample: {
      id: 'test-power',
      kind: 'power',
      title: 'Power cut tomorrow',
      body: '10:00 am – 3:00 pm',
      url: '/gold-power',
      actions: [],
    },
  },
];

const PERMS: { key: keyof ReminderPermissions; en: string; ta: string; hint?: string }[] = [
  { key: 'notifications', en: 'Notifications', ta: 'அறிவிப்புகள்' },
  { key: 'exactAlarm', en: 'Exact time', ta: 'சரியான நேரம்' },
  { key: 'fullScreen', en: 'Full screen', ta: 'முழுத்திரை' },
  // Without this Android shows full-screen reminders as a pop-up while the phone is unlocked and in use.
  { key: 'overApps', en: 'Full screen while using the phone', ta: 'போன் பயன்படுத்தும் போதும் முழுத்திரை', hint: 'Otherwise a pop-up appears when the phone is in use' },
];

const label = 'text-sm font-medium text-muted-foreground';

function Choice({
  value,
  options,
  onChange,
}: {
  value: string;
  options: { id: string; en: string; ta?: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          aria-pressed={value === o.id}
          className={`min-h-12 rounded-2xl px-2 py-1.5 text-center leading-tight ${
            value === o.id ? 'bg-tint font-semibold text-tint-foreground' : 'bg-background text-foreground'
          }`}
        >
          <span className="block text-base">{o.en}</span>
          {o.ta && <span className="block text-sm opacity-80">{o.ta}</span>}
        </button>
      ))}
    </div>
  );
}

function RemindersPage() {
  const [settings, setSettings] = useState<ReminderSettings>(DEFAULT_REMINDER_SETTINGS);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [perms, setPerms] = useState<ReminderPermissions | null>(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    setSettings(loadReminderSettings());
    remindersAvailable()
      .then(setAvailable)
      .catch(() => setAvailable(false));
  }, []);

  const refreshPerms = useCallback(() => {
    reminderPermissions()
      .then(setPerms)
      .catch((err) => logger.error('Reading reminder permissions failed', err));
  }, []);

  useEffect(() => {
    if (!available) return;
    refreshPerms();
    window.addEventListener('focus', refreshPerms);
    return () => window.removeEventListener('focus', refreshPerms);
  }, [available, refreshPerms]);

  const update = (kind: Kind, patch: Partial<MedicineReminder & TimedReminder>) => {
    const next = { ...settings, [kind]: { ...settings[kind], ...patch } } as ReminderSettings;
    setSettings(next);
    saveReminderSettings(next);
    window.dispatchEvent(new Event('reminders-changed'));
  };

  const chooseSound = async (kind: Kind, id: string) => {
    if (id !== 'custom') return update(kind, { sound: id as ReminderSound });
    try {
      const picked = await pickReminderSound();
      if (picked) {
        update(kind, { sound: 'custom', soundName: picked.name });
      }
    } catch (err) {
      logger.error('Picking a reminder sound failed', err);
    }
  };

  const test = async (c: Card) => {
    const s = settings[c.kind];
    try {
      await testReminder({ ...c.sample, at: Date.now() + 5000, repeatDaily: false, style: s.style, sound: s.sound });
      setNote('The test will ring in 5 seconds. · 5 விநாடியில் ஒலிக்கும்.');
    } catch (err) {
      logger.error('Test reminder failed', err);
      setNote('The test could not start.');
    }
  };

  return (
    <div className="min-h-screen bg-background pb-28">
      <PageHeader title="Reminders" subtitle="நினைவூட்டல்கள்" backHref="/settings" />
      <main className="mx-auto max-w-2xl space-y-5 px-4 py-5">
        {available === false && (
          <div className="rounded-3xl bg-card p-5">
            <p className="font-medium text-foreground">Reminders need the Veedu app 1.7 or newer on the phone</p>
            <p className="mt-1 text-base text-muted-foreground">நினைவூட்டல்களுக்கு போனில் ஸ்ரீ அம்மன் செயலி 1.7 தேவை</p>
            <p className="mt-2 text-sm text-muted-foreground">You can still set your choices here. They are used once the app is updated.</p>
          </div>
        )}

        {CARDS.map((c) => {
          const s = settings[c.kind];
          const timed = c.kind !== 'medicine';
          return (
            <section key={c.kind}>
              <p className={`px-1 pb-2 ${label}`}>
                {c.en} · {c.ta}
              </p>
              <div className="divide-y divide-border overflow-hidden rounded-3xl bg-card">
                <div className="flex min-h-16 items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-base font-semibold text-foreground">{s.on ? 'On' : 'Off'}</p>
                    <p className="text-sm text-muted-foreground">{c.hint}</p>
                  </div>
                  <Switch checked={s.on} onCheckedChange={(on) => update(c.kind, { on })} aria-label={`${c.en} reminders`} />
                </div>
                {s.on && (
                  <>
                    {timed && (
                      <div className="flex min-h-16 items-center justify-between gap-3 px-4 py-3">
                        <label htmlFor={`${c.kind}-time`} className="text-base text-foreground">
                          {c.kind === 'power' ? 'Evening before at' : 'Time'}
                          <span className="block text-sm text-muted-foreground">நேரம்</span>
                        </label>
                        <input
                          id={`${c.kind}-time`}
                          type="time"
                          value={(s as TimedReminder).time}
                          onChange={(e) => e.target.value && update(c.kind, { time: e.target.value })}
                          className="h-12 rounded-2xl bg-background px-3 text-lg text-foreground"
                        />
                      </div>
                    )}
                    <div className="space-y-2 px-4 py-4">
                      <p className={label}>How it shows</p>
                      <Choice
                        value={s.style}
                        onChange={(v) => update(c.kind, { style: v as ReminderStyle })}
                        options={[
                          { id: 'full', en: 'Full screen with sound', ta: 'முழுத்திரை + ஒலி' },
                          { id: 'popup', en: 'Pop-up', ta: 'பாப்-அப்' },
                        ]}
                      />
                    </div>
                    <div className="space-y-2 px-4 py-4">
                      <p className={label}>Sound</p>
                      <Choice value={s.sound} onChange={(v) => chooseSound(c.kind, v)} options={SOUNDS} />
                      {s.sound === 'custom' && s.soundName && <p className="text-sm text-muted-foreground">Chosen: {s.soundName}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => test(c)}
                      disabled={!available}
                      className={`${pill('tonal', 'md')} mx-4 my-3 w-[calc(100%-2rem)] disabled:opacity-50`}
                    >
                      Test in 5 seconds
                    </button>
                  </>
                )}
              </div>
            </section>
          );
        })}
        {note && (
          <p className="px-1 text-sm text-muted-foreground" role="status">
            {note}
          </p>
        )}

        <section>
          <p className={`px-1 pb-2 ${label}`}>Permissions · அனுமதிகள்</p>
          <div className="divide-y divide-border overflow-hidden rounded-3xl bg-card">
            {PERMS.filter((p) => p.key !== 'overApps' || typeof perms?.overApps === 'boolean' || !available).map((p) => (
              <div key={p.en} className="flex min-h-16 items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0 leading-tight">
                  <p className="text-base text-foreground">{p.en}</p>
                  <p className="text-sm text-muted-foreground">{p.ta}</p>
                  {p.hint && !perms?.[p.key] && <p className="mt-0.5 text-xs text-muted-foreground">{p.hint}</p>}
                </div>
                {!available ? (
                  <span className="text-sm text-muted-foreground">App only</span>
                ) : perms?.[p.key] ? (
                  <span className="text-sm font-semibold text-ok">Allowed</span>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      requestReminderPermission(p.key)
                        .then(refreshPerms)
                        .catch((err) => logger.error('Permission request failed', err))
                    }
                    className={`${pill('filled', 'md')} shrink-0`}
                  >
                    Allow
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

export default withAuth(RemindersPage);
