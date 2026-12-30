import type { Metadata } from 'next';
import { LegalSection, LegalShell } from '@/components/legal/legal-shell';
import { CONTACT_EMAIL, LEGAL_UPDATED } from '@/lib/legal-meta';

export const metadata: Metadata = {
  title: 'Privacy Policy · Veedu',
  description: 'How the Veedu app collects, uses and protects your data.',
};

export default function PrivacyPage() {
  return (
    <LegalShell title="Privacy Policy" subtitle="தனியுரிமைக் கொள்கை" updated={LEGAL_UPDATED}>
      <p>
        Veedu (&ldquo;the app&rdquo;, by Sri Amman) is a private app a family uses to track its home
        stock, medicines, milk, money and bills, and the shop&apos;s ledger. This policy explains what
        data the app keeps, why, and your choices. We keep the app&apos;s data to a minimum and never
        sell it or use it for advertising.
      </p>

      <LegalSection heading="What the app stores">
        <p>When you sign in with Google, we receive your name, email address and profile photo, to
          know who you are and show it in the app.</p>
        <p>What you enter stays in your family&apos;s own space: stock and medicine items, doses you
          mark taken, milk entries, money entries and bills, and — for the shop — customer names,
          phone numbers and rentals. The app does not take, store or upload any photos or files.</p>
        <p>If you add family members on this device, their names, and any email you type to invite
          them, are kept only on this device (in the browser&apos;s local storage) — they are not
          uploaded or shared.</p>
        <p>On a phone, the app stores a notification token so reminders can reach you, and small
          settings (reminder times, chosen language) on the device.</p>
      </LegalSection>

      <LegalSection heading="Where it is kept and who can see it">
        <p>Data is stored with Google Firebase (Firestore and Authentication). Access is
          limited by security rules to the accounts in your family: no other family and no member of
          the public can read your data. We (the app&apos;s operators) do not browse your family&apos;s
          content.</p>
        <p>Some data is also cached on your own device so the app works offline; signing out clears
          that cache.</p>
      </LegalSection>

      <LegalSection heading="Other services the app talks to">
        <p>To look up a product by barcode, the app sends only the barcode number (never your personal
          data) to product-information services. To show gold and silver rates, planned power cuts and
          related news, it fetches public information from their sources.</p>
      </LegalSection>

      <LegalSection heading="Children&apos;s data">
        <p>A family manager (a parent) sets up the family and may add other members, including a child,
          as a profile on the shared device, and decide which apps each profile can open. These profiles
          live only on the device; a child does not have a separate account and the app collects no data
          about a child beyond what the family itself enters. Nothing about a child is used for
          advertising, tracking or behavioural monitoring, and the app has no hidden or secret access.</p>
        <p>Under India&apos;s Digital Personal Data Protection Act 2023, processing a child&apos;s data
          needs a parent or guardian&apos;s verifiable consent. The family manager — a parent or
          guardian — gives that consent by setting up the family and adding the child as a profile.</p>
      </LegalSection>

      <LegalSection heading="Your choices and rights">
        <p>You can view and change your data in the app, delete items, and sign out (which clears the
          device cache). You can ask us to delete your account&apos;s data or to give you a copy of it,
          and a parent can withdraw consent for a child.</p>
        <p>To make any such request, contact {CONTACT_EMAIL}.</p>
      </LegalSection>

      <LegalSection heading="How long it is kept">
        <p>Your data stays until you or your family manager delete it, or until you ask us to remove
          your account. Backups made by Google Firebase follow Google&apos;s own retention.</p>
      </LegalSection>

      <LegalSection heading="Security">
        <p>Sign-in is through Google. Data in transit is encrypted (HTTPS), and access is restricted by
          Firebase security rules. No system is perfectly secure, so keep your Google account
          protected.</p>
      </LegalSection>

      <LegalSection heading="Changes and contact">
        <p>If this policy changes, the &ldquo;last updated&rdquo; date above changes and the app may ask
          you to read it again. Questions or requests: {CONTACT_EMAIL}.</p>
      </LegalSection>
    </LegalShell>
  );
}
