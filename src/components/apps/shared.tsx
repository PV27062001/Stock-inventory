'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { AlertTriangle, Check, ChevronLeft, ChevronRight, Clock, Delete, Loader2, Undo2, X, type LucideIcon } from 'lucide-react';
import { monthKey, monthLabel, shiftMonth } from '@/lib/dates';

/**
 * Shared pieces for the Medicines, Milk and Money apps, in one visual language (Material-style):
 * a coloured hero card, soft 24–28px rounded surfaces, grouped lists, pill buttons, and the app's
 * own colour (`--primary` is re-pointed per app in globals.css). SPEC §5 still applies: big
 * targets, the number pad, and errors that say what to do.
 */

/** Filled text fields: 56px tall, tonal background, app-coloured focus. */
export const fieldClass =
  'h-14 w-full rounded-2xl border-0 bg-secondary px-4 text-lg outline-none ring-1 ring-transparent transition-shadow focus:bg-card focus:ring-2 focus:ring-primary';

/** Pill buttons. `filled` = main action, `tonal` = secondary, `outline` = quiet. */
export const pill = (kind: 'filled' | 'tonal' | 'outline' = 'filled', size: 'md' | 'lg' = 'md') =>
  `inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-all active:scale-[0.98] disabled:opacity-50 ${
    size === 'lg' ? 'h-14 px-6 text-lg' : 'h-12 px-5 text-base'
  } ${
    kind === 'filled'
      ? 'bg-primary text-primary-foreground shadow-sm'
      : kind === 'tonal'
        ? 'bg-primary/10 text-primary dark:bg-primary/20'
        : 'bg-card text-foreground ring-1 ring-border'
  }`;

/** Choice chips (categories, quick amounts): selected = app colour. */
export const chip = (active: boolean) =>
  `min-h-14 rounded-full px-5 text-lg font-semibold transition-colors ${
    active ? 'bg-primary text-primary-foreground shadow-sm' : 'bg-secondary text-foreground ring-1 ring-border/70'
  }`;

export function LoadingNote({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 p-10 text-base text-muted-foreground">
      <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden /> {label}
    </div>
  );
}

/** A failure the person can act on: what happened, and a retry. */
export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-3xl bg-destructive/10 p-4 text-base ring-1 ring-destructive/30">
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" aria-hidden />
      <div className="min-w-0 flex-1">
        <p>{message}</p>
        {onRetry && (
          <button type="button" onClick={onRetry} className={`${pill('outline')} mt-2`}>
            Try again
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * The coloured card at the top of each app: the one number that matters right now.
 * Uses the app colour as a soft gradient, white text, large figures.
 */
export function Hero({
  eyebrow,
  title,
  subtitle,
  icon: Icon,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  children?: React.ReactNode;
}) {
  return (
    <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[hsl(var(--app-bar))] to-[hsl(var(--app-bar)/0.82)] p-5 text-white shadow-elevated">
      {Icon && <Icon className="pointer-events-none absolute -right-4 -top-4 h-28 w-28 text-white/10" aria-hidden />}
      <p className="relative text-sm font-semibold uppercase tracking-wider text-white/80">{eyebrow}</p>
      <p className="relative mt-1 text-[2rem] font-bold leading-tight tabular-nums">{title}</p>
      {subtitle && <p className="relative mt-1 text-base text-white/85">{subtitle}</p>}
      {children && <div className="relative mt-4">{children}</div>}
    </section>
  );
}

/** A titled block of the page, with an optional link on the right. */
export function Section({ title, action, children }: { title: string; action?: { label: string; href: string }; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex min-h-11 items-center justify-between gap-2 px-1">
        <h2 className="text-lg font-bold tracking-tight">{title}</h2>
        {action && (
          <Link href={action.href} className="flex h-11 items-center gap-0.5 rounded-full px-3 text-base font-semibold text-primary">
            {action.label}
            <ChevronRight className="h-5 w-5" aria-hidden />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

/** Rows inside one rounded card with hairline dividers (Google Settings style). */
export function ListGroup({ children }: { children: React.ReactNode }) {
  return <ul className="divide-y divide-border/70 overflow-hidden rounded-3xl bg-card shadow-soft ring-1 ring-border/60">{children}</ul>;
}

/** Round tonal icon, used at the start of list rows. */
export function IconBadge({ icon: Icon, tone = 'primary' }: { icon: LucideIcon; tone?: 'primary' | 'good' | 'bad' | 'muted' }) {
  const tones = {
    primary: 'bg-primary/10 text-primary dark:bg-primary/20',
    good: 'bg-brand-green/15 text-brand-green',
    bad: 'bg-destructive/10 text-destructive',
    muted: 'bg-secondary text-muted-foreground',
  };
  return (
    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${tones[tone]}`}>
      <Icon className="h-5 w-5" aria-hidden />
    </span>
  );
}

/** Friendly empty state: big tonal icon, a line of help, one action. */
export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text: string; action: { label: string; href: string } }) {
  return (
    <div className="flex flex-col items-center px-4 pt-8 text-center">
      <span className="flex h-24 w-24 items-center justify-center rounded-[32px] bg-primary/10 text-primary dark:bg-primary/20">
        <Icon className="h-12 w-12" aria-hidden />
      </span>
      <p className="mt-5 text-xl font-bold">{title}</p>
      <p className="mt-2 max-w-xs text-base text-muted-foreground">{text}</p>
      <Link href={action.href} className={`${pill('filled', 'lg')} mt-6`}>
        {action.label}
      </Link>
    </div>
  );
}

/** ‹ November 2026 › with 48px arrows; the right arrow stops at the current month. */
export function MonthSwitcher({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  const atNow = month >= monthKey();
  const arrow = 'flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground transition-colors disabled:opacity-30';
  return (
    <div className="flex items-center gap-2">
      <button type="button" className={arrow} onClick={() => onChange(shiftMonth(month, -1))} aria-label="Previous month">
        <ChevronLeft className="h-6 w-6" aria-hidden />
      </button>
      <p className="min-w-0 flex-1 truncate text-center text-lg font-bold tracking-tight">{monthLabel(month)}</p>
      <button type="button" className={arrow} onClick={() => onChange(shiftMonth(month, 1))} disabled={atNow} aria-label="Next month">
        <ChevronRight className="h-6 w-6" aria-hidden />
      </button>
    </div>
  );
}

/** Small summary figure on a soft card. */
export function StatTile({ label, value, tone = 'default' }: { label: string; value: string; tone?: 'default' | 'good' | 'bad' }) {
  const color = tone === 'good' ? 'text-brand-green' : tone === 'bad' ? 'text-destructive' : 'text-foreground';
  return (
    <div className="min-w-0 rounded-3xl bg-card p-4 shadow-soft ring-1 ring-border/60">
      <p className="truncate text-sm font-medium text-muted-foreground">{label}</p>
      <p className={`mt-1 truncate text-2xl font-bold tabular-nums tracking-tight ${color}`}>{value}</p>
    </div>
  );
}

/** English with the Tamil name underneath, as on every button and title in these apps. */
export function Bi({ en, ta, className = '' }: { en: string; ta?: string; className?: string }) {
  return (
    <span className={`flex min-w-0 flex-col leading-tight ${className}`}>
      <span className="truncate">{en}</span>
      {ta && <span className="truncate text-sm font-medium opacity-80">{ta}</span>}
    </span>
  );
}

const STATUS = {
  ok: { cls: 'bg-ok/15 text-ok', icon: Check },
  warn: { cls: 'bg-warn/15 text-warn', icon: Clock },
  muted: { cls: 'bg-secondary text-muted-foreground', icon: Clock },
};

/** Status is never colour alone: a tint, an icon and the word in both languages. */
export function StatusBadge({ tone, en, ta, icon }: { tone: keyof typeof STATUS; en: string; ta: string; icon?: LucideIcon }) {
  const Icon = icon ?? STATUS[tone].icon;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-base font-bold ${STATUS[tone].cls}`}>
      <Icon className="h-4 w-4" aria-hidden />
      {en} · {ta}
    </span>
  );
}

type UndoState = { id: number; message: string; ta?: string; undo: () => void | Promise<void> };

/**
 * "Saved" bar with a big Undo, shown after every change instead of asking "Are you sure?" first.
 * It stays 6 seconds. `aboveNav` lifts it over the app's bottom bar.
 */
export function useUndo({ aboveNav = false }: { aboveNav?: boolean } = {}) {
  const [state, setState] = useState<UndoState | null>(null);
  const [undoing, setUndoing] = useState(false);

  useEffect(() => {
    if (!state) return;
    const t = setTimeout(() => setState((s) => (s?.id === state.id ? null : s)), 6000);
    return () => clearTimeout(t);
  }, [state]);

  const show = useCallback((message: string, undo: UndoState['undo'], ta?: string) => {
    setState({ id: Date.now(), message, ta, undo });
  }, []);

  const bar = state ? (
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-x-0 z-[75] mx-auto max-w-md px-3 ${
        aboveNav ? 'bottom-[calc(env(safe-area-inset-bottom)+5.5rem)]' : 'bottom-[calc(env(safe-area-inset-bottom)+1rem)]'
      }`}
    >
      <div className="flex items-center gap-3 rounded-2xl bg-foreground py-2 pl-4 pr-2 text-background shadow-elevated">
        <Check className="h-6 w-6 shrink-0" aria-hidden />
        <Bi en={state.message} ta={state.ta} className="flex-1 text-lg font-semibold" />
        <button
          type="button"
          disabled={undoing}
          onClick={async () => {
            setUndoing(true);
            try {
              await state.undo();
            } finally {
              setUndoing(false);
              setState(null);
            }
          }}
          className="flex min-h-14 shrink-0 items-center gap-2 rounded-xl bg-background px-4 font-bold text-foreground disabled:opacity-60"
        >
          {undoing ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Undo2 className="h-5 w-5" aria-hidden />}
          <Bi en="Undo" ta="திரும்பு" />
        </button>
      </div>
    </div>
  ) : null;

  return { show, bar };
}

/** Limits typed text to a money or litre amount: digits, one point, two decimals, 7 characters. */
const pressKey = (text: string, key: string, decimal: boolean) => {
  if (key === 'back') return text.slice(0, -1);
  if (key === '.' && (!decimal || text.includes('.'))) return text;
  const next = text === '0' && key !== '.' ? key : text + key;
  if (next.length > 7 || /\.\d{3}$/.test(next)) return text;
  return next === '.' ? '0.' : next;
};

/**
 * The on-screen number pad: shows the value large, optional quick amounts, then 3×4 keys of 64px.
 * It never opens the phone keyboard, so nothing covers it and letters can't be typed by mistake.
 */
export function Keypad({
  value,
  onChange,
  unit,
  quick = [],
  decimal = true,
}: {
  value: string;
  onChange: (value: string) => void;
  unit?: string;
  quick?: number[];
  decimal?: boolean;
}) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', decimal ? '.' : '00', '0', 'back'];
  return (
    <div className="space-y-2">
      <p className="py-1 text-center text-[2.75rem] font-bold leading-tight tabular-nums" aria-live="polite">
        {unit === '₹' && <span className="mr-1 text-muted-foreground">₹</span>}
        <span className={value ? '' : 'text-muted-foreground/60'}>{value || '0'}</span>
        {unit && unit !== '₹' && <span className="ml-2 text-3xl text-muted-foreground">{unit}</span>}
      </p>
      {quick.length > 0 && (
        <div className="grid grid-cols-4 gap-2">
          {quick.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => onChange(String(q))}
              aria-pressed={value === String(q)}
              className={`h-14 rounded-2xl text-lg font-bold transition-colors ${
                value === String(q) ? 'bg-primary text-primary-foreground' : 'bg-card ring-2 ring-border'
              }`}
            >
              {unit === '₹' ? `₹${q}` : `${q} ${unit ?? ''}`}
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-3 gap-2">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => onChange(pressKey(value, k, decimal))}
            aria-label={k === 'back' ? 'Delete last digit' : k}
            className="flex h-16 items-center justify-center rounded-2xl bg-secondary text-[1.75rem] font-bold transition-colors active:bg-primary/20"
          >
            {k === 'back' ? <Delete className="h-7 w-7" aria-hidden /> : k}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * A sheet that slides up from the bottom: grab handle, title, a 56px Close, then the content.
 * Used for the number pad and for a day's entries.
 */
export function BottomSheet({
  open,
  title,
  description,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[70] bg-black/50 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          className="fixed inset-x-0 bottom-0 z-[71] mx-auto max-h-[92vh] max-w-md overflow-y-auto rounded-t-[28px] bg-card px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-2 shadow-elevated outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <div className="mx-auto mb-2 h-1.5 w-12 rounded-full bg-border" aria-hidden />
          <div className="flex items-start justify-between gap-2 px-1">
            <div className="min-w-0">
              <DialogPrimitive.Title className="text-xl font-bold">{title}</DialogPrimitive.Title>
              {description && <DialogPrimitive.Description className="text-base text-muted-foreground">{description}</DialogPrimitive.Description>}
            </div>
            <DialogPrimitive.Close className="flex min-h-14 shrink-0 items-center gap-1.5 rounded-xl bg-secondary px-3 font-semibold">
              <X className="h-5 w-5" aria-hidden /> Close
            </DialogPrimitive.Close>
          </div>
          <div className="mt-2">{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/**
 * Number entry for amounts and litres, as a sheet that slides up from the bottom with the
 * on-screen keypad and a full-width Save. Returns the number through `onSave`; empty or invalid
 * values are not accepted. (Kept as `NumberDialog` so existing screens need no change.)
 */
export function NumberDialog({
  open,
  title,
  description,
  initial,
  unit,
  quick = [],
  allowZero = false,
  saveLabel = 'Save',
  saveTa = 'சேமி',
  onSave,
  onClose,
}: {
  open: boolean;
  title: string;
  description?: string;
  initial?: number;
  unit?: string;
  quick?: number[];
  allowZero?: boolean;
  saveLabel?: string;
  saveTa?: string;
  onSave: (value: number) => void | Promise<void>;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setText(initial != null ? String(initial) : '');
      setSaving(false);
    }
  }, [open, initial]);

  const value = Number(text);
  const valid = text.trim() !== '' && Number.isFinite(value) && (allowZero ? value >= 0 : value > 0);

  const save = async () => {
    if (!valid || saving) return;
    setSaving(true);
    try {
      await onSave(Math.round(value * 100) / 100);
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet open={open} title={title} description={description} onClose={onClose}>
      <Keypad value={text} onChange={setText} unit={unit} quick={quick} decimal />
      <button
        type="button"
        onClick={save}
        disabled={!valid || saving}
        className="mt-2 flex h-16 w-full items-center justify-center gap-3 rounded-2xl bg-primary text-xl font-bold text-primary-foreground shadow-sm transition-opacity disabled:opacity-40"
      >
        {saving ? <Loader2 className="h-6 w-6 animate-spin" aria-hidden /> : <Check className="h-6 w-6" aria-hidden />}
        <Bi en={saveLabel} ta={saveTa} className="items-start" />
      </button>
    </BottomSheet>
  );
}
