import './globals.css';

import type { Metadata } from 'next';
import { Inter, Outfit } from 'next/font/google';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { Providers } from './providers';

// Outfit for headings, numbers and timers; Inter for UI text (docs/design).
const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const outfit = Outfit({
  subsets: ['latin'],
  weight: ['200', '300', '400', '500', '600'],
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
