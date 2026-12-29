'use client';

import type { ReactNode } from 'react';
import { PageHeader } from '@/components/ui/page-header';

/**
 * Shared frame for the Terms and Privacy pages. These are public (outside the (app) sign-in group),
 * so they are reachable from the sign-in screen and as a plain URL, which the Play Store needs.
 * The draft banner is deliberate: the text is a starting draft for a lawyer to finish, not final
 * legal wording (see docs/PLATFORM-ARCHITECTURE.md §4b "Legal").
 */
export function LegalShell({ title, subtitle, updated, children }: { title: string; subtitle: string; updated: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* No fixed backHref: goes back to wherever it was opened from (login, or Settings). */}
      <PageHeader title={title} subtitle={subtitle} />
      <main className="mx-auto max-w-2xl px-4 pb-16 pt-2">
        <div className="mb-5 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-foreground">
          <p className="font-semibold">Draft — to be reviewed by a lawyer before public release.</p>
          <p className="mt-1 text-muted-foreground">
            This describes how the app works today, in plain words. It is a starting point, not final
            legal advice.
          </p>
        </div>
        <p className="mb-6 text-sm text-muted-foreground">Last updated: {updated}</p>
        <div className="space-y-6 text-[0.95rem] leading-relaxed">{children}</div>
      </main>
    </div>
  );
}

/** One titled section of a legal page. */
export function LegalSection({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">{heading}</h2>
      <div className="space-y-2 text-muted-foreground">{children}</div>
    </section>
  );
}
