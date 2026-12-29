'use client';

import { useState } from 'react';
import type { User } from 'firebase/auth';
import { ShieldAlert, LogOut, Copy, Check } from 'lucide-react';
import { signOut } from '@/firebase/auth/auth-service';

/**
 * Shown when a signed-in Google account is not part of this family (e.g. a stranger who installed the
 * app and signed in). Instead of a bare error, it explains what to do: ask the family head to invite
 * this email, or switch to an account that is in the family. The account stays signed in but can read
 * nothing (Firestore rules + /api/access deny it); only the "use another account" button signs out.
 */
export function NoAccess({ user }: { user: User | null }) {
  const email = user?.email ?? '';
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked: the email is on screen to type */
    }
  };
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
      <div className="w-full max-w-sm space-y-5 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-tint text-tint-foreground">
          <ShieldAlert className="h-8 w-8" aria-hidden />
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">You&apos;re not in this family yet</h1>
          <p className="mt-1 text-sm text-muted-foreground">இந்தக் குடும்பத்தில் நீங்கள் சேர்க்கப்படவில்லை</p>
        </div>
        <div className="space-y-3 rounded-2xl bg-card p-4 text-left text-sm">
          <div>
            <p className="text-muted-foreground">Signed in as</p>
            <div className="mt-1 flex items-center gap-2">
              <span className="min-w-0 flex-1 break-all font-semibold">{email || '—'}</span>
              {email && (
                <button type="button" onClick={copy} aria-label="Copy email" className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-background px-3 text-xs font-semibold">
                  {copied ? <Check className="h-4 w-4 text-ok" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              )}
            </div>
          </div>
          <p className="text-muted-foreground">
            Veedu is private to one family. Ask the family head to <b className="text-foreground">invite this email</b> from Settings → Family, then open the app again.
          </p>
        </div>
        <button
          type="button"
          onClick={() => signOut('/login')}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-primary text-base font-semibold text-primary-foreground"
        >
          <LogOut className="h-5 w-5" aria-hidden /> Use another account
        </button>
      </div>
    </main>
  );
}
