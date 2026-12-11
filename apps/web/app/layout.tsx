import './globals.css';

import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';

import { LiveRegion } from '@/components/a11y/live-region';
import { SkipLink } from '@/components/a11y/skip-link';
import { ServiceWorkerRegistrar } from '@/components/pwa/service-worker-registrar';
import { cn } from '@/lib/utils';

import { Providers } from './providers';

// Outfit for headings, numbers and timers; Inter for UI text (docs/design).
// Self-hosted from the Fontsource packages (variable woff2, Latin subset)
// instead of next/font/google: builds then never fetch from Google Fonts,
// which made CI fail whenever that request broke.
const inter = localFont({
  src: '../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
  weight: '100 900',
  style: 'normal',
  display: 'swap',
  variable: '--font-inter',
});
const outfit = localFont({
  src: '../node_modules/@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2',
  weight: '100 900',
  style: 'normal',
  display: 'swap',
  variable: '--font-outfit',
});

export const metadata: Metadata = {
  title: { default: 'Raoly', template: '%s · Raoly' },
  description: 'Projects, time and focus — in one calm place.',
  manifest: '/manifest.webmanifest',
  // iOS reads these instead of the manifest for "Add to Home Screen".
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'Raoly' },
  icons: { apple: '/icons/apple-touch-icon.png' },
};

// Dark only, so one theme colour (the canvas) for the browser and OS chrome.
// Pinch-zoom stays on: no maximumScale.
export const viewport: Viewport = {
  themeColor: '#0e0e0e',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // Dark only in v1 (docs/design): .dark is fixed, so there is no theme
    // script and nothing to flash.
    <html lang="en" className={cn('dark', inter.variable, outfit.variable)}>
      <body className="min-h-screen antialiased">
        {/* First in the Tab order on every page, signed in or not. */}
        <SkipLink />
        {/* announce() writes here (lib/a11y/announce.ts). */}
        <LiveRegion />
        <Providers>{children}</Providers>
        <ServiceWorkerRegistrar />
      </body>
    </html>
  );
}
