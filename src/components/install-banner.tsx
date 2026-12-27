'use client';

import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { isNativeApp } from '@/lib/native';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Shows an in-app "Install app" banner on Android Chrome when the PWA is installable. */
export function InstallBanner() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    // Already installed as the Android app; the browser install prompt doesn't apply.
    if (isNativeApp()) return;

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setDeferred(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (!deferred || dismissed) return null;

  const install = async () => {
    await deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
  };

  return (
    <div className="fixed bottom-28 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2">
      {/* Text gets the full width (at 360px a single row squeezed it to one word per line);
          Install sits under it, Dismiss stays top-right. */}
      <div className="flex items-start gap-3 rounded-3xl bg-card p-3 shadow-elevated">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-tint text-tint-foreground">
          <Download className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="text-base font-semibold text-foreground">Install this app</p>
          <p className="text-sm text-muted-foreground">Add to your home screen for faster access</p>
          <button
            onClick={install}
            className="mt-2 min-h-12 rounded-full bg-primary px-6 text-base font-semibold text-primary-foreground active:scale-95"
          >
            Install
          </button>
        </div>
        <button
          onClick={() => setDismissed(true)}
          aria-label="Dismiss"
          className="flex h-12 w-12 items-center justify-center rounded-full text-muted-foreground hover:bg-background"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
