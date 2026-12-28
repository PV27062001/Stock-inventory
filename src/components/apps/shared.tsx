'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { AlertTriangle, Check, ChevronLeft, ChevronRight, Clock, Delete, Loader2, Undo2, X, type LucideIcon } from 'lucide-react';
import { monthKey, monthLabel, shiftMonth } from '@/lib/dates';
import { ContentSkeleton } from '@/components/ui/skeleton';

/**
 * Shared pieces for the Stock, Medicines, Milk, Money and Gold & Power apps, in the v3 Google-app
 * look (SPEC §5 "Look"): soft grey cards with no border on a white page, pill buttons, round icon
 * circles, sentence-case section titles. The app colour shows only as the filled button
 * (`--primary`) and the soft tint (`--tint`: tonal buttons, icon circles, the selected chip), both
 * set per app in globals.css. SPEC §5 still applies: big targets, the number pad, and errors that
 * say what to do.
 */

/** Filled text fields: 56px tall, soft grey fill, app-coloured focus outline. */
export const fieldClass =
  'h-14 w-full rounded-2xl border border-transparent bg-card px-4 text-lg outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary';

/** Pill buttons. `filled` = main action (app colour), `tonal` = secondary (soft tint), `outline` = quiet. */
export const pill = (kind: 'filled' | 'tonal' | 'outline' = 'filled', size: 'md' | 'lg' = 'md') =>
  `inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-all active:scale-[0.98] disabled:opacity-50 ${
    size === 'lg' ? 'h-14 px-6 text-lg' : 'h-12 px-5 text-base'
  } ${
    kind === 'filled'
      ? 'bg-primary text-primary-foreground'
      : kind === 'tonal'
        ? 'bg-tint text-tint-foreground'
        : 'border border-border bg-transparent text-foreground'
  }`;

/** Choice chips (categories, quick amounts): selected = the app's soft tint, else an outline. */
export const chip = (active: boolean) =>
  `min-h-12 rounded-xl border px-4 text-base font-semibold transition-colors ${
    active ? 'border-transparent bg-tint text-tint-foreground' : 'border-border bg-transparent text-foreground'
  }`;

/** A soft grey card (v3): no border, large rounded corners. */
export const cardClass = 'rounded-3xl bg-card';

/** A screen's content while it loads: a shimmer skeleton of the shape, not a spinner (spec 01 "Loading"). */
export function LoadingNote({ rows }: { label?: string; rows?: number }) {
  return <ContentSkeleton rows={rows} />;
}

/** A failure the person can act on: what happened, and a retry. */
export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-3xl bg-destructive/10 p-4 text-base">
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
 * The answer card at the top of each app: a small muted label and the one number that matters
 * right now, large, on a soft grey card. (`icon` is accepted but not drawn.)
 */
export function Hero({
  eyebrow,
  title,
  subtitle,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  children?: React.ReactNode;
}) {
  return (
    <section className="rounded-3xl bg-card p-5">
      <p className="text-sm font-medium text-muted-foreground">{eyebrow}</p>
      <p className="mt-1 text-[2.5rem] font-semibold leading-tight tracking-tight tabular-nums">{title}</p>
      {subtitle && <p className="mt-1 text-base text-muted-foreground">{subtitle}</p>}
      {children && <div className="mt-4">{children}</div>}
    </section>
  );
}

/** A titled block of the page, with an optional link on the right. */
export function Section({ title, action, children }: { title: string; action?: { label: string; href: string }; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex min-h-11 items-center justify-between gap-2 px-1">
        <h2 className="text-base font-semibold">{title}</h2>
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

/** Rows inside one soft grey card with hairline dividers. */
export function ListGroup({ children }: { children: React.ReactNode }) {
  return <ul className="divide-y divide-border overflow-hidden rounded-3xl bg-card">{children}</ul>;
}

/**
 * A 40px round icon at the start of a list row, as in Google Pay: a white circle on the grey card
 * with a muted icon. `tint` uses the app's soft tint (for the one row that needs attention).
 */
export function IconBadge({ icon: Icon, tone = 'primary' }: { icon: LucideIcon; tone?: 'primary' | 'good' | 'bad' | 'muted' | 'tint' }) {
  const tones = {
    primary: 'bg-background text-muted-foreground',
    muted: 'bg-background text-muted-foreground',
    good: 'bg-background text-ok',
    bad: 'bg-background text-destructive',
    tint: 'bg-tint text-tint-foreground',
  };
  return (
    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${tones[tone]}`}>
      <Icon className="h-5 w-5" aria-hidden />
    </span>
  );
}

/** Friendly empty state: a muted icon, a line of help, one action. */
export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text: string; action: { label: string; href: string } }) {
  return (
    <div className="flex flex-col items-center px-4 pt-8 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-tint text-tint-foreground">
        <Icon className="h-8 w-8" aria-hidden />
      </span>
      <p className="mt-4 text-xl font-semibold">{title}</p>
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
  const arrow = 'flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-card text-foreground transition-colors disabled:opacity-30';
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

/** Small summary figure on a soft grey card. */
export function StatTile({ label, value, tone = 'default' }: { label: string; value: string; tone?: 'default' | 'good' | 'bad' }) {
  const color = tone === 'good' ? 'text-ok' : tone === 'bad' ? 'text-destructive' : 'text-foreground';
  return (
    <div className="min-w-0 rounded-3xl bg-card p-4">
      <p className="truncate text-sm font-medium text-muted-foreground">{label}</p>
      <p className={`mt-1 truncate text-2xl font-semibold tabular-nums tracking-tight ${color}`}>{value}</p>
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

/**
 * A tappable label in two languages: the English word, with the Tamil smaller directly under it (as
 * bilingual apps do), never "English · Tamil" on one line, which breaks badly on small phones.
 * Long words wrap rather than being cut off.
 */
export function BiLabel({ en, ta, align = 'center' }: { en: string; ta?: string; align?: 'center' | 'start' }) {
  return (
    <span className={`flex min-w-0 flex-col leading-tight ${align === 'start' ? 'items-start text-left' : 'items-center text-center'}`}>
      <span className="break-words">{en}</span>
      {ta && <span className="break-words text-xs font-medium opacity-80">{ta}</span>}
    </span>
  );
}

const STATUS = {
  ok: { cls: 'text-ok', icon: Check },
  warn: { cls: 'text-warn', icon: Clock },
  muted: { cls: 'text-muted-foreground', icon: Clock },
};

/** Status is never colour alone: a small icon and the word in both languages, as coloured text. */
export function StatusBadge({ tone, en, ta, icon }: { tone: keyof typeof STATUS; en: string; ta: string; icon?: LucideIcon }) {
  const Icon = icon ?? STATUS[tone].icon;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold ${STATUS[tone].cls}`}>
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
      className={`snack-in fixed inset-x-0 z-[75] mx-auto max-w-md px-3 ${
        aboveNav ? 'bottom-[calc(env(safe-area-inset-bottom)+5.5rem)]' : 'bottom-[calc(env(safe-area-inset-bottom)+1rem)]'
      }`}
    >
      {/* Material snackbar: inverse colours, the Undo action in the app's light tint. */}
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
          className="flex min-h-14 shrink-0 items-center gap-2 rounded-full px-4 font-bold text-[hsl(var(--tint))] disabled:opacity-60"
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
      <p className="py-1 text-center text-[2.75rem] font-semibold leading-tight tracking-tight tabular-nums" aria-live="polite">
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
              className={`h-14 rounded-xl border text-lg font-semibold transition-colors ${
                value === String(q) ? 'border-transparent bg-tint text-tint-foreground' : 'border-border bg-transparent'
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
            className="flex h-16 items-center justify-center rounded-2xl bg-card text-[1.75rem] font-semibold transition-colors active:bg-tint"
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
        <DialogPrimitive.Overlay className="sheet-overlay fixed inset-0 z-[70] bg-black/50 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <DialogPrimitive.Content
          className="sheet-panel fixed inset-x-0 bottom-0 z-[71] mx-auto max-h-[92vh] max-w-md overflow-y-auto rounded-t-[1.75rem] bg-background px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-2 shadow-elevated outline-none data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <div className="mx-auto mb-2 h-1.5 w-12 rounded-full bg-border" aria-hidden />
          <div className="flex items-start justify-between gap-2 px-1">
            <div className="min-w-0">
              <DialogPrimitive.Title className="text-xl font-semibold">{title}</DialogPrimitive.Title>
              {description && <DialogPrimitive.Description className="text-base text-muted-foreground">{description}</DialogPrimitive.Description>}
            </div>
            <DialogPrimitive.Close className="flex min-h-14 shrink-0 items-center gap-1.5 rounded-full bg-card pl-3 pr-4 font-semibold">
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
        className="mt-2 flex h-16 w-full items-center justify-center gap-3 rounded-full bg-primary text-xl font-semibold text-primary-foreground transition-opacity disabled:opacity-40"
      >
        {saving ? <Loader2 className="h-6 w-6 animate-spin" aria-hidden /> : <Check className="h-6 w-6" aria-hidden />}
        <Bi en={saveLabel} ta={saveTa} className="items-start" />
      </button>
    </BottomSheet>
  );
}
