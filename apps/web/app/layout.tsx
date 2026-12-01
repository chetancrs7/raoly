import './globals.css';

import type { Metadata } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';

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
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // Dark only in v1 (docs/design): .dark is fixed, so there is no theme
    // script and nothing to flash.
    <html lang="en" className={cn('dark', inter.variable, outfit.variable)}>
      <body className="min-h-screen antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
