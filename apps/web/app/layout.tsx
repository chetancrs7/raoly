import './globals.css';

import { APP_NAME } from '@pm/shared';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { Header } from './header';

export const metadata: Metadata = {
  title: APP_NAME,
  description: 'Personal project management platform',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">
        <Header />
        {children}
      </body>
    </html>
  );
}
