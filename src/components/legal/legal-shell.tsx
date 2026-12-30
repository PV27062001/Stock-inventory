'use client';

import type { ReactNode } from 'react';
import { PageHeader } from '@/components/ui/page-header';

/**
 * Shared frame for the Terms and Privacy pages. These are public (outside the (app) sign-in group),
 * so they are reachable from the sign-in screen and as a plain URL, which the Play Store needs.
 */
export function LegalShell({ title, subtitle, updated, children }: { title: string; subtitle: string; updated: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* No fixed backHref: goes back to wherever it was opened from (login, or Settings). */}
      <PageHeader title={title} subtitle={subtitle} />
      <main className="mx-auto max-w-2xl px-4 pb-16 pt-2">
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
