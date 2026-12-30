import type { Metadata } from 'next';
import { LegalSection, LegalShell } from '@/components/legal/legal-shell';
import { CONTACT_EMAIL, LEGAL_UPDATED } from '@/lib/legal-meta';

export const metadata: Metadata = {
  title: 'Delete your account · Veedu',
  description: 'How to delete your Veedu account and all your data.',
};

export default function DeleteAccountPage() {
  return (
    <LegalShell title="Delete your account" subtitle="கணக்கை நீக்கு" updated={LEGAL_UPDATED}>
      <p>
        You can delete your Veedu account and the data stored under it at any time. This page explains
        how, what is removed, and how long it takes.
      </p>

      <LegalSection heading="Request deletion">
        <p>Email <b className="text-foreground">{CONTACT_EMAIL}</b> from the Google account you sign in
          with, with the subject <b className="text-foreground">&ldquo;Delete my account&rdquo;</b>. We
          verify it is your account and delete it.</p>
        <p>You do not need to install anything to make this request.</p>
      </LegalSection>

      <LegalSection heading="What is deleted">
        <p>All data stored under your account: your home stock and medicine items, the doses you marked
          taken, milk entries, money entries and bills, any family-member profiles on your device, and —
          for the shop — customer and rental records you created. Your account is also removed from the
          family&apos;s access list, so it can no longer sign in.</p>
      </LegalSection>

      <LegalSection heading="What is kept, and for how long">
        <p>Account data is deleted within <b className="text-foreground">30 days</b> of a verified
          request. We keep nothing after that except where the law requires it. Routine backups kept by
          Google Firebase follow Google&apos;s own retention schedule and then expire.</p>
      </LegalSection>

      <LegalSection heading="Delete some data instead of the whole account">
        <p>Inside the app you can delete individual items — a stock item, a bill, a money entry, a
          medicine — at any time, without deleting your whole account. Signing out also clears the copy
          of your data kept on that device.</p>
      </LegalSection>

      <LegalSection heading="Questions">
        <p>Write to {CONTACT_EMAIL}.</p>
      </LegalSection>
    </LegalShell>
  );
}
