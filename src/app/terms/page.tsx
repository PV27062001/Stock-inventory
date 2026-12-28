import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalSection, LegalShell } from '@/components/legal/legal-shell';
import { CONTACT_EMAIL, LEGAL_UPDATED } from '@/lib/legal-meta';

export const metadata: Metadata = {
  title: 'Terms of Use · Veedu',
  description: 'The terms for using the Veedu app.',
};

export default function TermsPage() {
  return (
    <LegalShell title="Terms of Use" subtitle="பயன்பாட்டு விதிமுறைகள்" updated={LEGAL_UPDATED}>
      <p>
        By using Veedu (&ldquo;the app&rdquo;, by Sri Amman) you agree to these terms. If you do not
        agree, please do not use the app.
      </p>

      <LegalSection heading="Who may use it">
        <p>The app is for a family&apos;s own use. You must sign in with a Google account that has been
          allowed into a household. You are responsible for keeping your account secure and for what is
          done under it.</p>
      </LegalSection>

      <LegalSection heading="Family manager and members">
        <p>The person who sets up a household (the family manager) can add members, including children,
          and decide what each may see and do. If you add someone as a member — especially a child —
          you confirm you have the authority to do so and to manage their use of the app, and you take
          responsibility for it. Access to a member&apos;s shared files is always shown to that member;
          the app provides no hidden monitoring.</p>
      </LegalSection>

      <LegalSection heading="Use the app properly">
        <p>Do not use the app to break the law, to store someone else&apos;s data without their
          knowledge, or to try to reach another family&apos;s data. Do not attempt to break the
          app&apos;s security.</p>
      </LegalSection>

      <LegalSection heading="Reminders are not medical advice">
        <p>Medicine reminders and dose notes are a convenience to help you remember; they are not
          medical advice and can be delayed or missed for reasons outside the app (the phone being off,
          no signal, battery saver). Always follow your doctor and the medicine&apos;s instructions, and
          do not rely on the app alone for health-critical doses.</p>
      </LegalSection>

      <LegalSection heading="Rates, power cuts and other information">
        <p>Gold and silver rates, planned power cuts and news come from outside sources and are shown
          for general information only. They may be wrong, delayed or unavailable. Do not rely on them
          for important decisions.</p>
      </LegalSection>

      <LegalSection heading="The app is provided as is">
        <p>The app is provided &ldquo;as is&rdquo;, without warranties. We try to keep it working and
          your data safe, but we cannot promise it will always be available or error-free. To the
          extent the law allows, we are not liable for loss arising from using, or being unable to use,
          the app.</p>
      </LegalSection>

      <LegalSection heading="Your data">
        <p>Your use of the app is also covered by our{' '}
          <Link href="/privacy" className="font-medium text-foreground underline">Privacy Policy</Link>.</p>
      </LegalSection>

      <LegalSection heading="Changes, ending use and law">
        <p>We may update these terms; the &ldquo;last updated&rdquo; date above will change. You may stop
          using the app at any time. These terms are governed by the laws of India.</p>
        <p>Questions: {CONTACT_EMAIL}.</p>
      </LegalSection>
    </LegalShell>
  );
}
