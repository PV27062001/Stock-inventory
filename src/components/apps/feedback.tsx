'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { playTaskDone } from '@/lib/task-sound';

/**
 * Shared feedback for every app (SPEC §5): a calm "done" screen and the Undo bar.
 * Classic look: neutral card surfaces, one ticked circle, no confetti. Tokens only.
 */

const DONE_MS = 1800;
const UNDO_MS = 5000;

/** Full-screen confirmation: ticked circle, title, detail, Done. Closes by itself after 2.5 s. */
export function DoneScreen({ open, title, detail, onClose }: { open: boolean; title: string; detail?: string; onClose: () => void }) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    try {
      navigator.vibrate?.(30);
    } catch {
      /* haptics are optional */
    }
    playTaskDone(); // a soft chime when a task is finished (off when Sound is off in Settings)
    const t = setTimeout(() => closeRef.current(), DONE_MS);
    return () => clearTimeout(t);
  }, [open]);

  if (!open) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-background px-6 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] text-center"
    >
      <span className="done-wrap" aria-hidden>
        <span className="done-ring" />
        <span className="done-ring done-ring-2" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
          <span key={a} className="done-dot" style={{ '--a': `${a}deg` } as React.CSSProperties} />
        ))}
        <span className="done-circle flex h-24 w-24 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <svg viewBox="0 0 24 24" className="h-12 w-12" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path className="done-tick" d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} />
          </svg>
        </span>
      </span>
      <p className="done-rise mt-6 max-w-xs text-2xl font-semibold text-foreground">{title}</p>
      {detail && <p className="done-rise mt-2 max-w-xs text-base text-muted-foreground">{detail}</p>}
      <button
        type="button"
        onClick={onClose}
        className="done-rise mt-10 flex h-14 w-full max-w-xs items-center justify-center rounded-full bg-primary text-lg font-semibold text-primary-foreground"
      >
        Done
      </button>
    </div>
  );
}

type UndoState = { id: number; message: string; undo?: () => void | Promise<void> };

/** Bar above the bottom nav for 5 s: the message and a 48px Undo (when the action can be undone). Render `{bar}` once. */
export function useUndo() {
  const [state, setState] = useState<UndoState | null>(null);
  const [undoing, setUndoing] = useState(false);

  useEffect(() => {
    if (!state) return;
    const t = setTimeout(() => setState((s) => (s?.id === state.id ? null : s)), UNDO_MS);
    return () => clearTimeout(t);
  }, [state]);

  const show = useCallback((message: string, undo?: () => void | Promise<void>) => {
    setState({ id: Date.now(), message, undo });
  }, []);

  const bar = state ? (
    <div role="status" aria-live="polite" className="snack-in fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-[75] mx-auto max-w-md px-3">
      <div className="flex items-center gap-3 rounded-3xl bg-card py-1.5 pl-4 pr-1.5 text-foreground shadow-elevated">
        <Check className="h-5 w-5 shrink-0 text-ok" aria-hidden />
        <p className="min-w-0 flex-1 truncate text-base font-medium">{state.message}</p>
        {state.undo && (
          <button
            type="button"
            disabled={undoing}
            onClick={async () => {
              setUndoing(true);
              try {
                await state.undo?.();
              } finally {
                setUndoing(false);
                setState(null);
              }
            }}
            className="flex h-12 shrink-0 items-center gap-2 rounded-full px-4 text-base font-semibold text-primary disabled:opacity-60"
          >
            {undoing && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            Undo
          </button>
        )}
      </div>
    </div>
  ) : null;

  return { show, bar };
}
