
import type {Metadata, Viewport} from 'next';
import './globals.css';
import { LanguageProvider } from '@/hooks/use-language';
import { Toaster } from '@/components/ui/toaster';
import { FirebaseClientProvider } from '@/firebase/client-provider';
import { ConditionalBottomNav } from '@/components/ui/conditional-bottom-nav';
import { AuthProvider } from '@/firebase/auth/auth-provider';
import { AlertProvider } from '@/components/alert-provider';
import { PWARegister } from '@/components/pwa-register';
import { InstallBanner } from '@/components/install-banner';
import { NotificationWatcher } from '@/components/app/notification-watcher';
import { AppUpdateBanner } from '@/components/app/app-update-banner';
import { SystemBarsSync } from '@/components/app/system-bars-sync';
import { ReminderSync } from '@/components/reminders/reminder-sync';
import { NavTracker } from '@/components/app/nav-tracker';
import { VeeduIntro } from '@/components/app/veedu-mark';
import { SetupPrompt } from '@/components/app/setup-prompt';
import { StaleBuildGuard } from '@/components/app/stale-build-guard';
import { moduleScript } from '@/modules/module-paths';

export const metadata: Metadata = {
  title: 'Veedu · வீடு',
  description: 'Home stock, medicines, milk, money, gold and power cuts, and the Sri Amman shop ledger, in one app',
  manifest: '/manifest.webmanifest',
  // iOS ignores SVG home-screen icons, so it gets a PNG; browsers use the SVG / PNG favicon.
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
  },
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Veedu' },
};

export const viewport: Viewport = {
  themeColor: '#1D2A5C',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&family=Inter:wght@400;500;600;700&family=Noto+Sans+Tamil:wght@400;500;600;700&display=swap" rel="stylesheet" />
        {/* Apply saved theme and module colour before paint to avoid a flash. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              '(function(){var r=document.documentElement;' +
              moduleScript() +
              "try{if(localStorage.getItem('simplestock_theme')==='dark'){r.classList.add('dark');}}catch(e){}})();",
          }}
        />
      </head>
      <body className="font-body antialiased bg-background min-h-screen overflow-x-hidden">
        <PWARegister />
        <FirebaseClientProvider>
          <AuthProvider>
            <LanguageProvider>
              <AlertProvider>
                {/* overflow-x-clip, not hidden: hidden makes this a scroll container and silently stops every sticky app bar. */}
                <div className="max-w-md mx-auto min-h-screen bg-background shadow-xl md:border-x overflow-x-clip pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-0">
                  {children}
                  <ConditionalBottomNav />
                </div>
                {/* Solid strips behind the status bar and gesture bar, so scrolled content never shows
                    through them on any page (height is 0 where there are no system-bar insets). */}
                <div id="status-bar-strip" aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[env(safe-area-inset-top)] bg-[hsl(var(--app-bar))]" />
                <div aria-hidden className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] h-[env(safe-area-inset-bottom)] bg-[var(--nav-bar-color,hsl(var(--background)))] transition-colors duration-200" />
                <VeeduIntro />
                <SetupPrompt />
                <StaleBuildGuard />
                <SystemBarsSync />
                <NavTracker />
                <ReminderSync />
                <NotificationWatcher />
                <InstallBanner />
                <AppUpdateBanner />
                <Toaster />
              </AlertProvider>
            </LanguageProvider>
          </AuthProvider>
        </FirebaseClientProvider>
      </body>
    </html>
  );
}
