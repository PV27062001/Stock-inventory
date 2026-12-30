'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { User } from 'firebase/auth';
import { FileText, LogOut } from 'lucide-react';
import { signOut } from '@/firebase/auth/auth-service';
import { hasAcceptedTos, acceptTosLocal, recordTosAcceptance } from '@/lib/consent';

/**
 * Blocks the app until the Terms of Use and Privacy Policy are accepted. New users accept on the
 * login screen (the sign-in button is disabled until they tick the box), so they never see this; it
 * catches anyone already signed in from before the terms existed, or after the terms change.
 */
export function ConsentGate({ user, children }: { user: User | null; children: React.ReactNode }) {
  // null = not read yet (brief; this is already behind the sign-in skeleton).
  const [accepted, setAccepted] = useState<boolean | null>(null);
  useEffect(() => setAccepted(hasAcceptedTos()), []);

  if (accepted === null) return null;
  if (accepted) return <>{children}</>;

  const accept = () => {
    acceptTosLocal();
    if (user) void recordTosAcceptance(user.uid);
    setAccepted(true);
  };
  return <ConsentScreen onAccept={accept} />;
}

export function ConsentScreen({ onAccept }: { onAccept: () => void }) {
  const [checked, setChecked] = useState(false);
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
      <div className="w-full max-w-sm space-y-5">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-tint text-tint-foreground">
          <FileText className="h-8 w-8" aria-hidden />
        </div>
        <div className="text-center">
          <h1 className="text-2xl font-semibold tracking-tight">Before you start</h1>
          <p className="mt-1 text-sm text-muted-foreground">தொடங்கும் முன்</p>
        </div>
        <p className="text-center text-sm text-muted-foreground">
          Please read and accept our{' '}
          <Link href="/terms" className="font-medium text-foreground underline">Terms of Use</Link> and{' '}
          <Link href="/privacy" className="font-medium text-foreground underline">Privacy Policy</Link> to use Veedu.
        </p>

        <label className="flex items-start gap-3 rounded-2xl bg-card p-4 text-left">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-[hsl(var(--primary))]"
            aria-label="I agree to the Terms of Use and Privacy Policy"
          />
          <span className="text-sm font-medium">
            I have read and agree to the Terms of Use and Privacy Policy.
          </span>
        </label>

        <button
          type="button"
          disabled={!checked}
          onClick={onAccept}
          className="flex min-h-12 w-full items-center justify-center rounded-full bg-primary text-base font-semibold text-primary-foreground disabled:opacity-50"
        >
          Agree &amp; continue · ஒப்புக்கொள்
        </button>
        <button
          type="button"
          onClick={() => signOut('/login')}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold text-muted-foreground"
        >
          <LogOut className="h-4 w-4" aria-hidden /> Not now — sign out
        </button>
      </div>
    </main>
  );
}
