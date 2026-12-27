'use client';

import './globals.css';
import { ErrorScreen } from '@/components/app/error-screen';

/** The root layout itself failed: same friendly screen, with its own html and body. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="en">
      <body className="font-body antialiased">
        <ErrorScreen error={error} />
      </body>
    </html>
  );
}
