'use client';

import { logger } from '@/lib/logger';

import { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { VeeduMark } from '@/components/app/veedu-mark';
import { signInWithGoogle, UnauthorizedEmailError } from '@/firebase/auth/auth-service';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import { BrandLoader } from '@/components/app/brand-loader';
import { NoAccess } from '@/components/Auth/no-access';
import { useAccess } from '@/lib/access';
import { acceptTosLocal, recordTosAcceptance } from '@/lib/consent';

function LoginContent() {
  const { user, loading } = useAuthUser();
  const access = useAccess(user);
  const router = useRouter();
  const [error, setError] = useState('');
  const [agreed, setAgreed] = useState(false);

  useEffect(() => {
    if (loading) return;
    // Only an allowed account moves on. A signed-in account that is not in the family falls through
    // to the NoAccess screen below (it is not bounced or silently signed out).
    if (user && access === 'allowed') {
      // They ticked the box to sign in; record that acceptance centrally, then enter.
      void recordTosAcceptance(user.uid);
      router.replace('/');
    }
  }, [user, loading, access, router]);

  // Includes the redirect sign-in flow: they arrive authenticated but not in the family.
  if (!loading && user && access === 'denied') {
    return <NoAccess user={user} />;
  }

  const handleGoogleSignIn = async () => {
    if (!agreed) return; // the button is disabled, but never sign in without acceptance
    setError('');
    acceptTosLocal(); // consent is given here, before the account is created
    try {
      await signInWithGoogle();
    } catch (e) {
      logger.error(e);
      // TEMP(diagnostic): surface the real native error so we can see the Google sign-in failure
      // reason on the device (the app loads the live site, so this shows without a new APK).
      const detail =
        e && typeof e === 'object'
          ? `${('code' in e ? `[${(e as { code?: unknown }).code}] ` : '')}${(e as { message?: unknown }).message ?? JSON.stringify(e)}`
          : String(e);
      setError(
        e instanceof UnauthorizedEmailError
          ? 'This Google account is not allowed to use this app.'
          : `Sign-in failed. ${detail}`
      );
    }
  };

  if (loading) {
    return <BrandLoader />;
  }

  return (
    <main className="min-h-screen p-4 flex flex-col justify-center items-center bg-background">
      <div className="mb-10 text-center">
        <div className="mx-auto mb-4 flex justify-center">
          <VeeduMark size={88} />
        </div>
        <h1 className="text-4xl font-extrabold tracking-tight text-foreground">Veedu</h1>
        <p className="mb-2 text-base font-bold text-muted-foreground">வீடு</p>
        <p className="text-sm text-muted-foreground max-w-sm mx-auto">
          Home stock, medicines, milk, money, gold rates and power cuts, and the shop&apos;s ledger, all in one place.
        </p>
      </div>

      <Card className="w-full max-w-sm rounded-3xl border-0 bg-card p-8 shadow-none">
        <h2 className="text-xl font-semibold mb-2 text-center">Welcome</h2>
        <p className="text-sm text-muted-foreground text-center mb-6">Sign in to access Inventory and Ledger</p>

        {error && (
          <p className="mb-4 rounded-2xl bg-background px-4 py-3 text-center text-sm font-medium text-destructive">
            {error}
          </p>
        )}
        
        <label className="mb-4 flex items-start gap-3 text-left">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-[hsl(var(--primary))]"
            aria-label="I agree to the Terms of Use and Privacy Policy"
          />
          <span className="text-sm text-muted-foreground">
            I agree to the{' '}
            <Link href="/terms" className="font-medium text-foreground underline">Terms of Use</Link> and{' '}
            <Link href="/privacy" className="font-medium text-foreground underline">Privacy Policy</Link>.
          </span>
        </label>

        <Button
          variant="outline"
          onClick={handleGoogleSignIn}
          disabled={!agreed}
          className="w-full h-12 text-base font-semibold rounded-full border border-border bg-background disabled:opacity-50"
        >
          <svg className="w-5 h-5 mr-2" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"/>
            <path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"/>
            <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0124 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"/>
            <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 01-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"/>
          </svg>
          Sign in with Google
        </Button>
      </Card>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<BrandLoader />}>
      <LoginContent />
    </Suspense>
  );
}
